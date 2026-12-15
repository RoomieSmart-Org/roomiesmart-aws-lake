import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  ApiError,
  createInvoiceGraphQL,
  fetchInvoicesGraphQL,
  markInvoicePaidGraphQL,
} from '../services/api';
import type { Invoice, InvoiceStatus, Property } from '../types/api';

interface BillingPanelProps {
  token: string;
  properties: Property[];
  canManage: boolean;
  onSessionExpired: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onInvoicesUpdated?: (invoices: Invoice[]) => void;
}

type StatusFilter = 'ALL' | InvoiceStatus;

const STATUS_META: Record<
  InvoiceStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: 'Pendiente',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  CONFIRMED: {
    label: 'Confirmada',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  COMPENSATED: {
    label: 'Compensada',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  PAID: {
    label: 'Pagada',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

const FILTER_OPTIONS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  { id: 'CONFIRMED', label: 'Confirmadas' },
  { id: 'PAID', label: 'Pagadas' },
  { id: 'COMPENSATED', label: 'Compensadas' },
  { id: 'PENDING', label: 'Pendientes' },
];

function formatCurrency(value: number): string {
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceCode(id: string): string {
  return `FAC-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

function formatPropertyFallback(propertyId: string): string {
  return `PROP-${propertyId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function BillingPanel({
  token,
  properties,
  canManage,
  onSessionExpired,
  onNotify,
  onInvoicesUpdated,
}: BillingPanelProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [propertyId, setPropertyId] = useState('');
  const [amount, setAmount] = useState('450');
  const [description, setDescription] = useState('Renta mensual y servicios');

  const propertyTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const prop of properties) {
      map.set(prop.id, `${prop.title} · ${prop.city}`);
    }
    return map;
  }, [properties]);

  useEffect(() => {
    if (!propertyId && properties.length > 0) {
      setPropertyId(properties[0].id);
    }
  }, [properties, propertyId]);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, isSubmitting]);

  const syncInvoices = useCallback(
    (nextList: Invoice[]) => {
      setInvoices(nextList);
      onInvoicesUpdated?.(nextList);
    },
    [onInvoicesUpdated]
  );

  const loadInvoices = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await fetchInvoicesGraphQL(token);
      syncInvoices(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las facturas registradas.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [token, onSessionExpired, syncInvoices]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      ALL: invoices.length,
      CONFIRMED: 0,
      PAID: 0,
      COMPENSATED: 0,
      PENDING: 0,
    };
    for (const inv of invoices) {
      counts[inv.status] += 1;
    }
    return counts;
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const code = formatInvoiceCode(inv.id).toLowerCase();
      const propLabel = (
        propertyTitleMap.get(inv.propertyId) ??
        formatPropertyFallback(inv.propertyId)
      ).toLowerCase();
      const desc = (inv.description ?? '').toLowerCase();
      return code.includes(q) || propLabel.includes(q) || desc.includes(q);
    });
  }, [invoices, statusFilter, searchQuery, propertyTitleMap]);

  const visibleSettledTotal = useMemo(() => {
    return filteredInvoices
      .filter((inv) => inv.status === 'CONFIRMED' || inv.status === 'PAID')
      .reduce((acc, inv) => acc + Number(inv.amount || 0), 0);
  }, [filteredInvoices]);

  const openModal = () => {
    if (!canManage) return;
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const trimmedProp = propertyId.trim();
    const numericAmount = Number(amount);

    if (!trimmedProp) {
      setFormError('Selecciona o ingresa una propiedad válida.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Ingresa un monto numérico mayor a 0.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      const created = await createInvoiceGraphQL(
        {
          propertyId: trimmedProp,
          amount: numericAmount,
          description: description.trim() || 'Cobro de renta y servicios',
          meterReadingId: `billing-${Date.now()}`,
        },
        token
      );
      setIsModalOpen(false);
      onNotify(
        'success',
        `Factura ${formatInvoiceCode(created.id)} emitida (${STATUS_META[created.status].label}).`
      );
      await loadInvoices();
      window.setTimeout(() => {
        void loadInvoices();
      }, 1500);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Error al emitir la factura.';
      setFormError(message);
      onNotify('error', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkPaid = async (invoiceId: string) => {
    if (!canManage) return;
    setPayingInvoiceId(invoiceId);
    setError(null);
    try {
      const updated = await markInvoicePaidGraphQL(invoiceId, token);
      const nextList = invoices.map((item) =>
        item.id === updated.id ? updated : item
      );
      syncInvoices(nextList);
      onNotify('success', 'Pago registrado correctamente.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el pago de la factura.';
      setError(message);
      onNotify('error', message);
    } finally {
      setPayingInvoiceId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            <Receipt className="h-5 w-5 text-teal-700" />
            Facturación
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Control de cobros y estado de pagos por propiedad.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadInvoices()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            Actualizar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Emitir factura
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter pills + search + settled summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-teal-200 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      active
                        ? 'bg-teal-700/10 text-teal-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {statusCounts[opt.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar FAC-, propiedad o concepto"
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:justify-end">
              <span className="text-slate-500">Confirmado / pagado</span>
              <strong className="font-display font-semibold tabular-nums text-slate-900">
                {formatCurrency(visibleSettledTotal)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Historial de facturas ({filteredInvoices.length}
            {filteredInvoices.length !== invoices.length
              ? ` de ${invoices.length}`
              : ''}
            )
          </h2>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
            Cargando facturas...
          </div>
        ) : invoices.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-sm text-slate-500">
              No existen facturas emitidas todavía.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={openModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Emitir primera factura
              </button>
            )}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-slate-500">
              Ninguna factura coincide con los filtros seleccionados.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="block divide-y divide-slate-100 md:hidden">
              {filteredInvoices.map((invoice) => {
                const meta = STATUS_META[invoice.status];
                const isPaying = payingInvoiceId === invoice.id;
                const propertyLabel =
                  propertyTitleMap.get(invoice.propertyId) ??
                  formatPropertyFallback(invoice.propertyId);
                return (
                  <article key={invoice.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-semibold text-slate-900"
                          title={invoice.propertyId}
                        >
                          {propertyLabel}
                        </p>
                        <p
                          className="mt-0.5 font-mono text-xs text-slate-500"
                          title={invoice.id}
                        >
                          {formatInvoiceCode(invoice.id)}
                        </p>
                      </div>
                      <span
                        title={`Estado técnico: ${invoice.status}`}
                        className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        {invoice.description || 'Cobro de servicios'}
                      </span>
                      <span className="font-display text-base font-bold tabular-nums text-slate-900">
                        {formatCurrency(invoice.amount)}
                      </span>
                    </div>

                    {invoice.compensationReason && (
                      <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {invoice.compensationReason}
                      </p>
                    )}

                    {canManage && invoice.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        disabled={isPaying}
                        onClick={() => void handleMarkPaid(invoice.id)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                      >
                        {isPaying ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CreditCard className="h-3.5 w-3.5" />
                        )}
                        Registrar pago
                      </button>
                    )}

                    {invoice.status === 'PAID' && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Liquidada
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Código</th>
                    <th className="px-4 py-3">Propiedad</th>
                    <th className="px-4 py-3 text-right">Monto</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Observación</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((invoice) => {
                    const meta = STATUS_META[invoice.status];
                    const isPaying = payingInvoiceId === invoice.id;
                    const propertyLabel =
                      propertyTitleMap.get(invoice.propertyId) ??
                      formatPropertyFallback(invoice.propertyId);
                    return (
                      <tr key={invoice.id} className="hover:bg-slate-50/80">
                        <td
                          className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-slate-600"
                          title={invoice.id}
                        >
                          {formatInvoiceCode(invoice.id)}
                        </td>
                        <td
                          className="px-4 py-3 text-slate-900"
                          title={invoice.propertyId}
                        >
                          <div className="font-medium">{propertyLabel}</div>
                          {invoice.description && (
                            <div className="text-xs text-slate-500">
                              {invoice.description}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(invoice.amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            title={`Estado técnico: ${invoice.status}`}
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {invoice.compensationReason ? (
                            <span className="text-rose-700">
                              {invoice.compensationReason}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {canManage && invoice.status === 'CONFIRMED' ? (
                            <button
                              type="button"
                              disabled={isPaying}
                              onClick={() => void handleMarkPaid(invoice.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 disabled:opacity-60"
                            >
                              {isPaying ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CreditCard className="h-3.5 w-3.5" />
                              )}
                              Registrar pago
                            </button>
                          ) : invoice.status === 'PAID' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Liquidada
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* On-demand Invoice Creation Modal */}
      {canManage && isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="billing-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              setIsModalOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <button
              type="button"
              onClick={() => !isSubmitting && setIsModalOpen(false)}
              aria-label="Cerrar"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>

            <h2
              id="billing-modal-title"
              className="font-display text-xl font-semibold text-slate-900"
            >
              Emitir factura
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Registra un cobro asociado a una propiedad.
            </p>

            {formError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleFormSubmit(e)}
              className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <label
                  htmlFor="billing-property-id"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Propiedad
                </label>
                {properties.length > 0 ? (
                  <select
                    id="billing-property-id"
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  >
                    {properties.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.title} — {prop.city}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="billing-property-id"
                    type="text"
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    placeholder="Referencia de propiedad"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="billing-amount"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Monto (USD)
                </label>
                <input
                  id="billing-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="billing-description"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Concepto
                </label>
                <input
                  id="billing-description"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Renta mensual y servicios"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 sm:col-span-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Emitir factura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
