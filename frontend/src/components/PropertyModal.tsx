import { FormEvent, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import type { Property, PropertyPayload } from '../types/api';

interface PropertyModalProps {
  editingProperty: Property | null;
  onClose: () => void;
  onSave: (payload: PropertyPayload, editingId?: string) => Promise<void>;
}

export function PropertyModal({
  editingProperty,
  onClose,
  onSave,
}: PropertyModalProps) {
  const [title, setTitle] = useState(editingProperty?.title ?? '');
  const [description, setDescription] = useState(editingProperty?.description ?? '');
  const [price, setPrice] = useState(
    editingProperty ? String(editingProperty.price) : ''
  );
  const [city, setCity] = useState(editingProperty?.city ?? '');
  const [address, setAddress] = useState(editingProperty?.address ?? '');
  const [rooms, setRooms] = useState(
    editingProperty ? String(editingProperty.rooms) : '1'
  );
  const [available, setAvailable] = useState(editingProperty?.available ?? true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    const parsedRooms = Number.parseInt(rooms, 10);

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('El precio debe ser un número mayor a cero.');
      return;
    }

    if (!Number.isInteger(parsedRooms) || parsedRooms < 1) {
      setError('La cantidad de habitaciones debe ser al menos 1.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          price: parsedPrice,
          city: city.trim(),
          address: address.trim(),
          rooms: parsedRooms,
          available,
        },
        editingProperty?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la propiedad.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl shadow-black/60">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="text-xl font-bold text-white">
          {editingProperty ? 'Editar propiedad' : 'Publicar nueva propiedad'}
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          {editingProperty
            ? 'Actualiza la información de tu anuncio en el catálogo.'
            : 'Completa los datos para listar tu propiedad en RoomieSmart.'}
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
              Título
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Apartaestudio moderno en Chapinero"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
              Descripción
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Amoblado, buena iluminación natural, servicios incluidos..."
              className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Precio mensual (USD)
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="1200"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Habitaciones
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={rooms}
                onChange={(e) => setRooms(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Ciudad
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bogotá"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Dirección
              </label>
              <input
                type="text"
                required
                maxLength={255}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle 53 #7-20"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-3">
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
            />
            <div>
              <div className="text-sm font-medium text-slate-200">
                Disponible para arriendo
              </div>
              <div className="text-xs text-slate-400">
                Desmárcalo si la propiedad ya fue ocupada temporalmente.
              </div>
            </div>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingProperty ? 'Guardar cambios' : 'Publicar propiedad'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
