import { FormEvent } from 'react';
import { DollarSign, MapPin, RotateCcw, Search } from 'lucide-react';
import type { PropertyFiltersState } from '../types/api';

interface PropertyFiltersProps {
  filters: PropertyFiltersState;
  isLoading: boolean;
  onChange: (next: PropertyFiltersState) => void;
  onApply: () => void;
  onReset: () => void;
}

export function PropertyFilters({
  filters,
  isLoading,
  onChange,
  onApply,
  onReset,
}: PropertyFiltersProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onApply();
  };

  const hasActiveFilters =
    filters.city.trim().length > 0 || filters.maxPrice.trim().length > 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg shadow-black/20 backdrop-blur-sm"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={filters.city}
            onChange={(e) => onChange({ ...filters, city: e.target.value })}
            placeholder="Filtrar por ciudad (ej. Bogotá, Medellín)"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="relative md:col-span-4">
          <DollarSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="number"
            min="0"
            step="any"
            value={filters.maxPrice}
            onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
            placeholder="Precio máximo mensual"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            Buscar
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              title="Limpiar filtros"
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-slate-400 transition hover:border-slate-600 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
