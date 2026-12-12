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
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:border-teal-300 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              property.available
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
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
            <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
              Tu publicación
            </span>
          )}
        </div>

        <h3 className="mt-3.5 font-display text-lg font-semibold leading-snug text-slate-900 group-hover:text-teal-800">
          {property.title}
        </h3>

        <div className="mt-2 flex items-baseline gap-1">
          <span className="font-display text-2xl font-bold tracking-tight tabular-nums text-teal-700">
            {currencyFormatter.format(Number(property.price))}
          </span>
          <span className="text-xs text-slate-500">/ mes</span>
        </div>

        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
          {property.description || 'Sin descripción adicional.'}
        </p>
      </div>

      <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
        <div className="space-y-1.5 text-sm text-slate-600">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <span>
              <strong className="font-medium text-slate-900">
                {property.city}
              </strong>
              {' — '}
              <span className="text-slate-600">{property.address}</span>
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <BedDouble className="h-4 w-4 text-teal-700" />
              {property.rooms}{' '}
              {property.rooms === 1 ? 'habitación' : 'habitaciones'}
            </span>
            {formattedDate && (
              <span className="inline-flex items-center gap-1 tabular-nums">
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
                  className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                >
                  {isDeleting ? 'Eliminando...' : 'Confirmar eliminación'}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(property)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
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
