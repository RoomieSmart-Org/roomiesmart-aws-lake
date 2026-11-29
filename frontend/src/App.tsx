import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Home,
  Loader2,
  Plus,
  Sparkles,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { Navbar } from './components/Navbar';
import { PropertyCard } from './components/PropertyCard';
import { PropertyFilters } from './components/PropertyFilters';
import { PropertyModal } from './components/PropertyModal';
import {
  ApiError,
  createProperty,
  deleteProperty,
  fetchProperties,
  loginUser,
  logoutUser,
  registerUser,
  updateProperty,
  validateSession,
} from './services/api';
import type {
  LoginRequest,
  Property,
  PropertyFiltersState,
  PropertyPayload,
  RegisterRequest,
  TokenClaims,
} from './types/api';

const TOKEN_STORAGE_KEY = 'roomiesmart_access_token';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<TokenClaims | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const [properties, setProperties] = useState<Property[]>([]);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [filters, setFilters] = useState<PropertyFiltersState>({
    city: '',
    maxPrice: '',
  });

  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(
    null
  );
  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  // Valida el token persistido al cargar la aplicación
  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        if (active) setIsCheckingSession(false);
        return;
      }

      try {
        const claims = await validateSession(storedToken);
        if (active && claims.valid) {
          setToken(storedToken);
          setUser(claims);
        } else if (active) {
          clearSession();
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) setIsCheckingSession(false);
      }
    }

    void hydrateSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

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

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const completeAuth = async (accessToken: string, successMessage: string) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
    setToken(accessToken);
    const claims = await validateSession(accessToken);
    setUser(claims);
    showToast('success', successMessage);
  };

  const handleLogin = async (payload: LoginRequest) => {
    const tokens = await loginUser(payload);
    await completeAuth(tokens.accessToken, 'Sesión iniciada correctamente.');
  };

  const handleRegister = async (payload: RegisterRequest) => {
    const tokens = await registerUser(payload);
    await completeAuth(tokens.accessToken, 'Cuenta creada y sesión iniciada.');
  };

  const handleLogout = async () => {
    const currentToken = token;
    clearSession();
    if (currentToken) {
      try {
        await logoutUser(currentToken);
      } catch {
        // Si el token ya expiró o Redis no responde, la sesión local igual queda cerrada
      }
    }
    showToast('success', 'Has cerrado sesión.');
  };

  const handleSaveProperty = async (
    payload: PropertyPayload,
    editingId?: string
  ) => {
    if (!token) {
      setAuthModalMode('login');
      throw new ApiError(401, 'Debes iniciar sesión para gestionar propiedades.');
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
        clearSession();
      }
      throw err;
    }
  };

  const handleDeleteProperty = async (id: string) => {
    if (!token) {
      setAuthModalMode('login');
      showToast('error', 'Inicia sesión para eliminar tu propiedad.');
      return;
    }

    try {
      await deleteProperty(id, token);
      setProperties((prev) => prev.filter((item) => item.id !== id));
      showToast('success', 'Propiedad eliminada del catálogo.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
      }
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar la propiedad.'
      );
    }
  };

  const availableCount = properties.filter((p) => p.available).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar
        user={user}
        isCheckingSession={isCheckingSession}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        onOpenCreateProperty={() => {
          setEditingProperty(null);
          setIsPropertyModalOpen(true);
        }}
        onLogout={() => void handleLogout()}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md ${
              toast.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/90 text-rose-200'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="mb-8 flex flex-col justify-between gap-6 rounded-3xl border border-slate-800/90 bg-gradient-to-br from-slate-900 via-slate-900/90 to-indigo-950/40 p-6 sm:p-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
              <Sparkles className="h-3.5 w-3.5" />
              RoomieSmart Cloud Platform
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Encuentra tu próximo hogar compartido
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400 sm:text-base">
              Explora propiedades verificadas en tiempo real, filtra por ciudad y
              presupuesto, o publica tus propios espacios con autenticación JWT.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-center">
              <div className="text-2xl font-bold text-white">{properties.length}</div>
              <div className="text-xs text-slate-400">Propiedades</div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-center">
              <div className="text-2xl font-bold text-emerald-400">
                {availableCount}
              </div>
              <div className="text-xs text-slate-400">Disponibles</div>
            </div>
          </div>
        </section>

        <section className="mb-8">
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
        </section>

        {catalogError && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{catalogError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadProperties(filters)}
              className="shrink-0 rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              Reintentar
            </button>
          </div>
        )}

        {isLoadingProperties ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800/80 bg-slate-900/40 py-20 text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            <p className="mt-3 text-sm">Cargando catálogo de propiedades...</p>
          </div>
        ) : properties.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-indigo-400">
              <Home className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">
              No hay propiedades que coincidan
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-400">
              Intenta ajustar los filtros de búsqueda o sé el primero en publicar un
              espacio disponible.
            </p>
            <button
              type="button"
              onClick={() => {
                if (user) {
                  setEditingProperty(null);
                  setIsPropertyModalOpen(true);
                } else {
                  setAuthModalMode('login');
                }
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              {user ? 'Publicar propiedad' : 'Inicia sesión para publicar'}
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                isOwner={Boolean(user && user.userId === property.ownerId)}
                onEdit={(item) => {
                  setEditingProperty(item);
                  setIsPropertyModalOpen(true);
                }}
                onDelete={handleDeleteProperty}
              />
            ))}
          </section>
        )}
      </main>

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      )}

      {isPropertyModalOpen && (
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

export default App;
