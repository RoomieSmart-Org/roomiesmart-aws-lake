import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Globe,
  Home,
  Loader2,
  LogOut,
  Monitor,
  Plus,
  Receipt,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { BillingPanel } from '../components/BillingPanel';
import { IotMetersPanel } from '../components/IotMetersPanel';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyFilters } from '../components/PropertyFilters';
import { PropertyModal } from '../components/PropertyModal';
import {
  ApiError,
  createProperty,
  deleteProperty,
  fetchInvoicesGraphQL,
  fetchIotAlerts,
  fetchProperties,
  updateProperty,
} from '../services/api';
import type {
  Invoice,
  MeterReading,
  Property,
  PropertyFiltersState,
  PropertyPayload,
  TokenClaims,
} from '../types/api';

interface DashboardPageProps {
  user: TokenClaims;
  token: string;
  onLogout: () => Promise<void>;
  onSessionExpired: () => void;
}

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

type DashboardTab = 'properties' | 'billing' | 'iot';

type PlatformKind = 'desktop' | 'mobile' | 'web';

const ROLE_LABELS: Record<string, string> = {
  LANDLORD: 'Propietario',
  TENANT: 'Inquilino',
  ADMIN: 'Admin',
};

function detectRuntimePlatform(): { kind: PlatformKind; label: string } {
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    const ua = navigator.userAgent || '';
    if ('roomieConfig' in win || /Electron/i.test(ua)) {
      return { kind: 'desktop', label: 'Cliente Desktop' };
    }
    if ('Capacitor' in win || /Android|iPhone|iPad|iPod/i.test(ua)) {
      return { kind: 'mobile', label: 'App Móvil' };
    }
  }
  return { kind: 'web', label: 'Plataforma Web' };
}

export function DashboardPage({
  user,
  token,
  onLogout,
  onSessionExpired,
}: DashboardPageProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('properties');
  const [properties, setProperties] = useState<Property[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [iotAlerts, setIotAlerts] = useState<MeterReading[]>([]);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [filters, setFilters] = useState<PropertyFiltersState>({
    city: '',
    maxPrice: '',
  });

  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const platform = useMemo(() => detectRuntimePlatform(), []);
  const roleLabel = ROLE_LABELS[user.role] ?? user.role;

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadProperties = useCallback(
    async (activeFilters?: PropertyFiltersState) => {
      setIsLoadingProperties(true);
      setCatalogError(null);
      try {
        const list = await fetchProperties(activeFilters);
        setProperties(list);
      } catch (err) {
        setCatalogError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las propiedades.'
        );
      } finally {
        setIsLoadingProperties(false);
      }
    },
    []
  );

  const loadOperationalKpis = useCallback(async () => {
    const [invoicesResult, alertsResult] = await Promise.allSettled([
      fetchInvoicesGraphQL(token),
      fetchIotAlerts(token),
    ]);
    if (invoicesResult.status === 'fulfilled') {
      setInvoices(invoicesResult.value);
    }
    if (alertsResult.status === 'fulfilled') {
      setIotAlerts(alertsResult.value);
    }
  }, [token]);

  useEffect(() => {
    void loadProperties();
    void loadOperationalKpis();
  }, [loadProperties, loadOperationalKpis]);

  const canManageProperties = user.role === 'LANDLORD' || user.role === 'ADMIN';

  const openCreateProperty = () => {
    if (!canManageProperties) return;
    setActiveTab('properties');
    setEditingProperty(null);
    setIsPropertyModalOpen(true);
  };

  const handleSaveProperty = async (
    payload: PropertyPayload,
    editingId?: string
  ) => {
    if (!canManageProperties) {
      throw new ApiError(
        403,
        'Solo los propietarios pueden publicar o administrar propiedades.'
      );
    }

    try {
      if (editingId) {
        await updateProperty(editingId, payload, token);
        showToast('success', 'Propiedad actualizada correctamente.');
      } else {
        await createProperty(payload, token);
        showToast('success', 'Propiedad publicada en el catálogo.');
      }
      await loadProperties(filters);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
      }
      throw err;
    }
  };

  const handleDeleteProperty = async (id: string) => {
    if (!canManageProperties) {
      showToast(
        'error',
        'Solo los propietarios pueden publicar o administrar propiedades.'
      );
      return;
    }

    try {
      await deleteProperty(id, token);
      setProperties((prev) => prev.filter((item) => item.id !== id));
      showToast('success', 'Propiedad eliminada del catálogo.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar la propiedad.'
      );
    }
  };

  const confirmedOrPaidCount = invoices.filter(
    (inv) => inv.status === 'CONFIRMED' || inv.status === 'PAID'
  ).length;
  const compensatedCount = invoices.filter(
    (inv) => inv.status === 'COMPENSATED'
  ).length;

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof Home;
  }> = [
    { id: 'properties', label: 'Propiedades', icon: Home },
    { id: 'billing', label: 'Facturación', icon: Receipt },
    { id: 'iot', label: 'Medidores', icon: Cpu },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop / Electron Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 shadow-sm">
            <Building2 className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-lg font-bold tracking-tight text-slate-900">
              Roomie<span className="text-teal-700">Smart</span>
            </span>
            <p className="truncate text-xs text-slate-500">
              Gestión de vivienda
            </p>
          </div>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex-1 space-y-1 px-3 py-4"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-teal-50 font-medium text-teal-800 ring-1 ring-inset ring-teal-200/80'
                    : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-teal-700" />
              <span
                className="truncate text-xs font-medium text-slate-800"
                title={user.email}
              >
                {user.email}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                {roleLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500">
                {platform.kind === 'desktop' ? (
                  <Monitor className="h-3 w-3 text-teal-700" />
                ) : platform.kind === 'mobile' ? (
                  <Smartphone className="h-3 w-3 text-teal-700" />
                ) : (
                  <Globe className="h-3 w-3 text-teal-700" />
                )}
                {platform.label}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void onLogout()}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar (< lg) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 shadow-sm">
              <Building2 className="h-4 w-4 text-white" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              Roomie<span className="text-teal-700">Smart</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden max-w-[140px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 xs:inline-flex sm:inline-flex"
              title={`${user.email} (${roleLabel})`}
            >
              {user.email.split('@')[0]}
            </span>
            <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-medium text-teal-800">
              {user.role === 'LANDLORD'
                ? 'Cuenta Propietario'
                : user.role === 'TENANT'
                  ? 'Cuenta Inquilino'
                  : 'Cuenta Admin'}
            </span>
            <button
              type="button"
              onClick={() => void onLogout()}
              aria-label="Cerrar sesión"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-20 left-4 right-4 z-50 sm:left-auto sm:right-6 lg:bottom-5 lg:max-w-md">
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-md ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
          {/* Compact 4-KPI summary strip */}
          <section
            aria-label="Indicadores operativos"
            className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">Propiedades</span>
                <Home className="h-3.5 w-3.5 shrink-0 text-teal-700" />
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900">
                {properties.length}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">Facturas confirmadas</span>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-700">
                {confirmedOrPaidCount}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">Facturas observadas</span>
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-amber-700">
                {compensatedCount}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span className="truncate">Alertas activas</span>
                <Cpu className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-rose-700">
                {iotAlerts.length}
              </div>
            </div>
          </section>

          {activeTab === 'properties' && (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Propiedades
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {canManageProperties
                      ? 'Explora propiedades verificadas en tiempo real, filtra por ciudad y presupuesto, o administra tus espacios.'
                      : 'Explora propiedades verificadas en tiempo real y filtra por ciudad o presupuesto.'}
                  </p>
                </div>

                {canManageProperties && (
                  <button
                    type="button"
                    onClick={openCreateProperty}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 sm:self-auto"
                  >
                    <Plus className="h-4 w-4" />
                    Publicar propiedad
                  </button>
                )}
              </div>

              <PropertyFilters
                filters={filters}
                isLoading={isLoadingProperties}
                onChange={setFilters}
                onApply={() => void loadProperties(filters)}
                onReset={() => {
                  const empty = { city: '', maxPrice: '' };
                  setFilters(empty);
                  void loadProperties(empty);
                }}
              />

              {catalogError && (
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
                    <span>{catalogError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadProperties(filters)}
                    className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {isLoadingProperties ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500 shadow-sm">
                  <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
                  <p className="mt-3 text-sm">
                    Cargando catálogo de propiedades...
                  </p>
                </div>
              ) : properties.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Home className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
                    No hay propiedades que coincidan
                  </h2>
                  <p className="mt-1 max-w-md text-sm text-slate-500">
                    {canManageProperties
                      ? 'Intenta ajustar los filtros de búsqueda o publica un nuevo espacio disponible.'
                      : 'Intenta ajustar los filtros de búsqueda para encontrar más opciones disponibles.'}
                  </p>
                  {canManageProperties && (
                    <button
                      type="button"
                      onClick={openCreateProperty}
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
                    >
                      <Plus className="h-4 w-4" />
                      Publicar propiedad
                    </button>
                  )}
                </div>
              ) : (
                <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {properties.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      isOwner={
                        canManageProperties && user.userId === property.ownerId
                      }
                      onEdit={(item) => {
                        if (!canManageProperties) return;
                        setEditingProperty(item);
                        setIsPropertyModalOpen(true);
                      }}
                      onDelete={handleDeleteProperty}
                    />
                  ))}
                </section>
              )}
            </div>
          )}

          {activeTab === 'billing' && (
            <BillingPanel
              token={token}
              properties={properties}
              canManage={canManageProperties}
              onSessionExpired={onSessionExpired}
              onNotify={showToast}
              onInvoicesUpdated={setInvoices}
            />
          )}

          {activeTab === 'iot' && (
            <IotMetersPanel
              token={token}
              properties={properties}
              canManage={canManageProperties}
              onSessionExpired={onSessionExpired}
              onNotify={showToast}
              onAlertsUpdated={setIotAlerts}
            />
          )}
        </main>
      </div>

      {/* Native-style Fixed Bottom Navigation Bar (< lg / Mobile Capacitor) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon
                className={`h-5 w-5 ${
                  isActive ? 'text-teal-700' : 'text-slate-400'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {canManageProperties && isPropertyModalOpen && (
        <PropertyModal
          editingProperty={editingProperty}
          onClose={() => {
            setIsPropertyModalOpen(false);
            setEditingProperty(null);
          }}
          onSave={handleSaveProperty}
        />
      )}
    </div>
  );
}
