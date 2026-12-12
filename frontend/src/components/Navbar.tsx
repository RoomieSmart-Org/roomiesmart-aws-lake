import { Building2, LogOut, Plus, UserCheck } from 'lucide-react';
import type { TokenClaims } from '../types/api';

interface NavbarProps {
  user: TokenClaims;
  canManageProperties: boolean;
  onOpenCreateProperty: () => void;
  onLogout: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  LANDLORD: 'Propietario',
  TENANT: 'Inquilino',
  ADMIN: 'Admin',
};

export function Navbar({
  user,
  canManageProperties,
  onOpenCreateProperty,
  onLogout,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 shadow-sm">
            <Building2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Roomie<span className="text-teal-700">Smart</span>
            </span>
            <p className="text-xs text-slate-500">
              Gestión inteligente de vivienda
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
            <UserCheck className="h-4 w-4 text-teal-700" />
            <span className="max-w-[160px] truncate text-slate-700 sm:max-w-[200px]">
              {user.email}
            </span>
            <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
          </div>

          {canManageProperties && (
            <button
              type="button"
              onClick={onOpenCreateProperty}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
            >
              <Plus className="h-4 w-4" />
              Publicar propiedad
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}
