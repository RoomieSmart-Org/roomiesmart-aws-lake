import { Building2, LogIn, LogOut, Plus, UserCheck, UserPlus } from 'lucide-react';
import type { TokenClaims } from '../types/api';

interface NavbarProps {
  user: TokenClaims | null;
  isCheckingSession: boolean;
  onOpenAuth: (mode: 'login' | 'register') => void;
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
  isCheckingSession,
  onOpenAuth,
  onOpenCreateProperty,
  onLogout,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 shadow-lg shadow-indigo-500/20">
            <Building2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">
              Roomie<span className="text-indigo-400">Smart</span>
            </span>
            <p className="text-xs text-slate-400">Catálogo inteligente de vivienda</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isCheckingSession ? (
            <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-800/80" />
          ) : user ? (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-sm">
                <UserCheck className="h-4 w-4 text-emerald-400" />
                <span className="max-w-[180px] truncate text-slate-200">{user.email}</span>
                <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
                  {ROLE_LABELS[user.role] ?? user.role}
                </span>
              </div>

              <button
                type="button"
                onClick={onOpenCreateProperty}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                <Plus className="h-4 w-4" />
                Publicar propiedad
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-300 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
              >
                <LogIn className="h-4 w-4" />
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
              >
                <UserPlus className="h-4 w-4" />
                Crear cuenta
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
