import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Cpu,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import {
  ApiError,
  fetchIotAlerts,
  fetchMeterReadingsByProperty,
  ingestMeterReading,
} from '../services/api';
import type {
  AlertLevel,
  MeterReading,
  MeterType,
  Property,
} from '../types/api';

interface IotMetersPanelProps {
  token: string;
  properties: Property[];
  canManage: boolean;
  onSessionExpired: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onAlertsUpdated?: (alerts: MeterReading[]) => void;
}

type LevelFilter = 'ALL' | AlertLevel;
type TypeFilter = 'ALL' | MeterType;

const ALERT_META: Record<
  AlertLevel,
  { label: string; badgeClass: string; dotColor: string }
> = {
  NORMAL: {
    label: 'Normal',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotColor: '#059669',
  },
  WARNING: {
    label: 'Advertencia',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
    dotColor: '#D97706',
  },
  CRITICAL: {
    label: 'Crítica',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    dotColor: '#E11D48',
  },
};

const METER_TYPE_LABELS: Record<MeterType, string> = {
  ELECTRICITY: 'Electricidad',
  WATER: 'Agua',
  TEMPERATURE: 'Temperatura',
};

const DEFAULT_UNITS: Record<MeterType, string> = {
  ELECTRICITY: 'kWh',
  WATER: 'm3',
  TEMPERATURE: 'C',
};

const CRITICAL_THRESHOLDS: Record<MeterType, number> = {
  ELECTRICITY: 500,
  WATER: 50,
  TEMPERATURE: 45,
};

const LEVEL_FILTERS: Array<{ id: LevelFilter; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  { id: 'NORMAL', label: 'Normal' },
  { id: 'WARNING', label: 'Advertencia' },
  { id: 'CRITICAL', label: 'Crítica' },
];

const TYPE_FILTERS: Array<{ id: TypeFilter; label: string }> = [
  { id: 'ALL', label: 'Todos' },
  { id: 'ELECTRICITY', label: 'Electricidad' },
  { id: 'WATER', label: 'Agua' },
  { id: 'TEMPERATURE', label: 'Temperatura' },
];

function formatPropertyFallback(propertyId: string): string {
  return `PROP-${propertyId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface ConsumptionTrendChartProps {
  readings: MeterReading[];
  propertyLabel: string;
  selectedType: TypeFilter;
}

function ConsumptionTrendChart({
  readings,
  propertyLabel,
  selectedType,
}: ConsumptionTrendChartProps) {
  const chartSeries = useMemo(() => {
    const resolvedType: MeterType =
      selectedType !== 'ALL'
        ? selectedType
        : readings[0]?.meterType ?? 'ELECTRICITY';

    const points = readings
      .filter((r) => r.meterType === resolvedType)
      .sort(
        (a, b) =>
          new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
      );

    return { type: resolvedType, points };
  }, [readings, selectedType]);

  const { type, points } = chartSeries;
  const unit = points[0]?.unit ?? DEFAULT_UNITS[type];
  const criticalThreshold = CRITICAL_THRESHOLDS[type];

  if (points.length < 2) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-teal-700" />
              Tendencia de consumo
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {propertyLabel} · {METER_TYPE_LABELS[type]} ({unit})
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500">
          Registra al menos 2 lecturas para visualizar la tendencia
        </div>
      </section>
    );
  }

  const width = 640;
  const height = 200;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const rawValues = points.map((p) => Number(p.value));
  const dataMax = Math.max(...rawValues);
  const dataMin = Math.min(...rawValues, 0);
  const includeThreshold = dataMax >= criticalThreshold * 0.55;
  const yMax = Math.max(
    includeThreshold ? Math.max(dataMax, criticalThreshold) * 1.12 : dataMax * 1.15,
    10
  );
  const yMin = Math.min(dataMin, 0);
  const ySpan = Math.max(yMax - yMin, 1);

  const coords = points.map((pt, idx) => {
    const x =
      padLeft + (points.length === 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
    const y = padTop + innerH - ((Number(pt.value) - yMin) / ySpan) * innerH;
    return { pt, x, y };
  });

  const linePath = coords
    .map((c, idx) => {
      if (idx === 0) return `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
      const prev = coords[idx - 1];
      const cx = ((prev.x + c.x) / 2).toFixed(1);
      return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${c.y.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
    })
    .join(' ');

  const baselineY = padTop + innerH;
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  const gridTicks = [0, 0.33, 0.66, 1].map((ratio) => {
    const val = yMin + ratio * ySpan;
    const y = padTop + innerH - ratio * innerH;
    return { val, y };
  });

  const thresholdY =
    includeThreshold
      ? padTop + innerH - ((criticalThreshold - yMin) / ySpan) * innerH
      : null;

  const xLabelIndices = Array.from(
    new Set([0, Math.floor((coords.length - 1) / 2), coords.length - 1])
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-teal-700" />
            Tendencia de consumo
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {propertyLabel} · {METER_TYPE_LABELS[type]} ({unit}) ·{' '}
            {points.length} lecturas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Normal
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Advertencia
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-600" />
            Crítica
          </span>
          {thresholdY !== null && (
            <span className="inline-flex items-center gap-1 text-rose-700">
              <span className="inline-block w-3 border-t border-dashed border-rose-500" />
              Umbral {criticalThreshold} {unit}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-48 w-full overflow-visible"
          role="img"
          aria-label={`Gráfica de tendencia de ${METER_TYPE_LABELS[type]} para ${propertyLabel}`}
        >
          <defs>
            <linearGradient id="iotTealArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F766E" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {gridTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="#F1F5F9"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] tabular-nums"
              >
                {Math.round(tick.val)}
              </text>
            </g>
          ))}

          {/* Critical threshold dashed reference */}
          {thresholdY !== null && (
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={thresholdY}
              y2={thresholdY}
              stroke="#E11D48"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              opacity="0.7"
            />
          )}

          {/* Area fill + smooth line */}
          <path d={areaPath} fill="url(#iotTealArea)" />
          <path
            d={linePath}
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Data points with native tooltip */}
          {coords.map(({ pt, x, y }) => {
            const meta = ALERT_META[pt.alertLevel];
            return (
              <g key={pt.id}>
                <circle
                  cx={x}
                  cy={y}
                  r="4.5"
                  fill={meta.dotColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  className="cursor-pointer"
                >
                  <title>{`${pt.deviceId} · ${pt.value} ${pt.unit} (${meta.label}) · ${new Date(pt.recordedAt).toLocaleString()}`}</title>
                </circle>
              </g>
            );
          })}

          {/* X-axis labels */}
          {xLabelIndices.map((idx) => {
            const c = coords[idx];
            return (
              <text
                key={idx}
                x={c.x}
                y={height - 6}
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === coords.length - 1
                      ? 'end'
                      : 'middle'
                }
                className="fill-slate-400 text-[10px] tabular-nums"
              >
                {formatShortTime(c.pt.recordedAt)}
              </text>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

export function IotMetersPanel({
  token,
  properties,
  canManage,
  onSessionExpired,
  onNotify,
  onAlertsUpdated,
}: IotMetersPanelProps) {
  const [propertyId, setPropertyId] = useState('');
  const [meterType, setMeterType] = useState<MeterType>('ELECTRICITY');
  const [value, setValue] = useState('145.5');
  const [deviceId, setDeviceId] = useState('medidor-principal-01');

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');

  const [propertyReadings, setPropertyReadings] = useState<MeterReading[]>([]);
  const [alerts, setAlerts] = useState<MeterReading[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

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

  const loadTelemetry = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [alertList, propList] = await Promise.all([
        fetchIotAlerts(token),
        propertyId
          ? fetchMeterReadingsByProperty(propertyId, token)
          : Promise.resolve([]),
      ]);
      setAlerts(alertList);
      onAlertsUpdated?.(alertList);
      setPropertyReadings(propList);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el historial de medidores.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [token, propertyId, onSessionExpired, onAlertsUpdated]);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  const combinedReadings = useMemo(() => {
    const byId = new Map<string, MeterReading>();
    for (const item of [...propertyReadings, ...alerts]) {
      byId.set(item.id, item);
    }
    return Array.from(byId.values()).sort(
      (a, b) =>
        new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );
  }, [propertyReadings, alerts]);

  const levelCounts = useMemo(() => {
    const counts: Record<LevelFilter, number> = {
      ALL: combinedReadings.length,
      NORMAL: 0,
      WARNING: 0,
      CRITICAL: 0,
    };
    for (const r of combinedReadings) {
      counts[r.alertLevel] += 1;
    }
    return counts;
  }, [combinedReadings]);

  const filteredReadings = useMemo(() => {
    return combinedReadings.filter((r) => {
      if (levelFilter !== 'ALL' && r.alertLevel !== levelFilter) return false;
      if (typeFilter !== 'ALL' && r.meterType !== typeFilter) return false;
      return true;
    });
  }, [combinedReadings, levelFilter, typeFilter]);

  const activePropertyLabel = propertyId
    ? propertyTitleMap.get(propertyId) ?? formatPropertyFallback(propertyId)
    : 'Todas las propiedades';

  const openModal = () => {
    if (!canManage) return;
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const trimmedProp = propertyId.trim();
    const numericVal = Number(value);

    if (!trimmedProp) {
      setFormError('Selecciona o ingresa una propiedad válida.');
      return;
    }
    if (!Number.isFinite(numericVal)) {
      setFormError('Ingresa un valor numérico válido para la lectura.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      const saved = await ingestMeterReading(
        {
          propertyId: trimmedProp,
          deviceId: deviceId.trim() || 'medidor-principal-01',
          meterType,
          value: numericVal,
          unit: DEFAULT_UNITS[meterType],
        },
        token
      );
      setIsModalOpen(false);
      const alertMeta = ALERT_META[saved.alertLevel];
      onNotify(
        saved.alertLevel === 'CRITICAL' ? 'error' : 'success',
        `Lectura registrada (${METER_TYPE_LABELS[saved.meterType]}: ${saved.value} ${saved.unit}) — ${alertMeta.label}.`
      );
      await loadTelemetry();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired();
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la lectura del medidor.';
      setFormError(message);
      onNotify('error', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            <Cpu className="h-5 w-5 text-teal-700" />
            Medidores
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Consumo registrado y alertas por propiedad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {properties.length > 0 && (
            <select
              aria-label="Seleccionar propiedad"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            >
              {properties.map((prop) => (
                <option key={prop.id} value={prop.id}>
                  {prop.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadTelemetry()}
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
              Registrar lectura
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

      {/* Minimalist SVG Consumption Trend Chart */}
      <ConsumptionTrendChart
        readings={propertyReadings}
        propertyLabel={activePropertyLabel}
        selectedType={typeFilter}
      />

      {/* Quick Filters by Alert Level & Meter Type */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {LEVEL_FILTERS.map((opt) => {
              const active = levelFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLevelFilter(opt.id)}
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
                    {levelCounts[opt.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TYPE_FILTERS.map((opt) => {
              const active = typeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypeFilter(opt.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Lecturas y alertas recientes ({filteredReadings.length}
            {filteredReadings.length !== combinedReadings.length
              ? ` de ${combinedReadings.length}`
              : ''}
            )
          </h2>
          <span className="text-xs text-slate-500">
            Alertas activas:{' '}
            <strong className="tabular-nums text-rose-700">
              {alerts.length}
            </strong>
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
            Cargando lecturas de medidores...
          </div>
        ) : combinedReadings.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-sm text-slate-500">
              Aún no hay lecturas registradas para esta propiedad.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={openModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Registrar primera lectura
              </button>
            )}
          </div>
        ) : filteredReadings.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-slate-500">
              Ninguna lectura coincide con los filtros activos.
            </p>
            <button
              type="button"
              onClick={() => {
                setLevelFilter('ALL');
                setTypeFilter('ALL');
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
              {filteredReadings.map((reading) => {
                const meta = ALERT_META[reading.alertLevel];
                const propertyLabel =
                  propertyTitleMap.get(reading.propertyId) ??
                  formatPropertyFallback(reading.propertyId);
                return (
                  <article key={reading.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-semibold text-slate-900"
                          title={reading.propertyId}
                        >
                          {propertyLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {reading.deviceId} ·{' '}
                          {METER_TYPE_LABELS[reading.meterType]}
                        </p>
                      </div>
                      <span
                        title={`Nivel técnico: ${reading.alertLevel}`}
                        className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs tabular-nums text-slate-500">
                        {new Date(reading.recordedAt).toLocaleString()}
                      </span>
                      <span className="font-display text-base font-bold tabular-nums text-slate-900">
                        {reading.value} {reading.unit}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Propiedad</th>
                    <th className="px-4 py-3">Dispositivo</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3 text-right">Lectura</th>
                    <th className="px-4 py-3">Nivel</th>
                    <th className="px-4 py-3">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReadings.map((reading) => {
                    const meta = ALERT_META[reading.alertLevel];
                    const propertyLabel =
                      propertyTitleMap.get(reading.propertyId) ??
                      formatPropertyFallback(reading.propertyId);
                    return (
                      <tr key={reading.id} className="hover:bg-slate-50/80">
                        <td
                          className="px-4 py-3 font-medium text-slate-900"
                          title={reading.propertyId}
                        >
                          {propertyLabel}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                          {reading.deviceId}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-600">
                          {METER_TYPE_LABELS[reading.meterType]}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {reading.value} {reading.unit}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            title={`Nivel técnico: ${reading.alertLevel}`}
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-500">
                          {new Date(reading.recordedAt).toLocaleString()}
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

      {/* On-demand Meter Reading Modal */}
      {canManage && isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="iot-modal-title"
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
              id="iot-modal-title"
              className="font-display text-xl font-semibold text-slate-900"
            >
              Registrar lectura
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa una nueva medición de consumo para la propiedad.
            </p>

            {formError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <label
                  htmlFor="iot-property-id"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Propiedad
                </label>
                {properties.length > 0 ? (
                  <select
                    id="iot-property-id"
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
                    id="iot-property-id"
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
                  htmlFor="iot-meter-type"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Tipo de medidor
                </label>
                <select
                  id="iot-meter-type"
                  value={meterType}
                  onChange={(e) => setMeterType(e.target.value as MeterType)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                >
                  <option value="ELECTRICITY">Electricidad (kWh)</option>
                  <option value="WATER">Agua (m3)</option>
                  <option value="TEMPERATURE">Temperatura (°C)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="iot-value"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Lectura ({DEFAULT_UNITS[meterType]})
                </label>
                <input
                  id="iot-value"
                  type="number"
                  step="0.1"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="iot-device-id"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Dispositivo
                </label>
                <input
                  id="iot-device-id"
                  type="text"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="medidor-principal-01"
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
                  Registrar lectura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
