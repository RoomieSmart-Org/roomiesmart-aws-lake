import { useState } from 'react';
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Property } from '../types/api';

interface PropertyCardProps {
  property: Property;
  isOwner: boolean;
  onEdit: (property: Property) => void;
  onDelete: (id: string) => Promise<void>;
}

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function PropertyCard({
  property,
  isOwner,
  onEdit,
  onDelete,
}: PropertyCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(property.id);
    } finally {
      setIsDeleting(false);
      setConfirmingDelete(false);
    }
  };

  const formattedDate = property.createdAt
    ? dateFormatter.format(new Date(property.createdAt))
    : '';

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-lg shadow-black/20 transition duration-200 hover:-translate-y-0.5 hover:border-indigo-500/50 hover:shadow-indigo-950/40">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
              property.available
                ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                : 'bg-rose-500/10 text-rose-300 ring-rose-500/30'
            }`}
          >
            {property.available ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            {property.available ? 'Disponible' : 'No disponible'}
          </span>

          {isOwner && (
            <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
              Tu publicación
            </span>
          )}
        </div>

        <h3 className="mt-3.5 text-lg font-semibold leading-snug text-white group-hover:text-indigo-200">
          {property.title}
        </h3>

        <div className="mt-2 flex items-baseline gap-1">
          <span className="text-2xl font-bold tracking-tight text-indigo-400">
            {currencyFormatter.format(Number(property.price))}
          </span>
          <span className="text-xs text-slate-400">/ mes</span>
        </div>

        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-400">
          {property.description || 'Sin descripción adicional.'}
        </p>
      </div>

      <div className="mt-5 space-y-3 border-t border-slate-800/80 pt-4">
        <div className="space-y-1.5 text-sm text-slate-300">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
            <span>
              <strong className="font-medium text-white">{property.city}</strong>
              {' — '}
              <span className="text-slate-400">{property.address}</span>
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <BedDouble className="h-4 w-4 text-emerald-400" />
              {property.rooms} {property.rooms === 1 ? 'habitación' : 'habitaciones'}
            </span>
            {formattedDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formattedDate}
              </span>
            )}
          </div>
        </div>

        {isOwner && (
          <div className="flex items-center gap-2 pt-1">
            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
                >
                  {isDeleting ? 'Eliminando...' : 'Confirmar eliminación'}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(property)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-indigo-500/10 hover:text-indigo-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/60 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
