import { useCallback, useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import {
  loginUser,
  logoutUser,
  registerUser,
  validateSession,
} from './services/api';
import type { LoginRequest, RegisterRequest, TokenClaims } from './types/api';

const TOKEN_STORAGE_KEY = 'roomiesmart_access_token';

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

export function App() {
  const [pathname, setPathname] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<TokenClaims | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const navigate = useCallback((to: string, replace = false) => {
    const target = normalizePath(to);
    if (normalizePath(window.location.pathname) !== target) {
      if (replace) {
        window.history.replaceState(null, '', target);
      } else {
        window.history.pushState(null, '', target);
      }
    }
    setPathname(target);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  // Valida la sesión contra MS-03 antes de renderizar cualquier ruta protegida
  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        if (active) {
          setUser(null);
          setToken(null);
          setIsCheckingSession(false);
        }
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

  // Guardas de enrutamiento basadas en el estado real de autenticación
  useEffect(() => {
    if (isCheckingSession) return;

    const isAuthenticated = Boolean(user && token);

    if (isAuthenticated) {
      if (pathname !== '/dashboard') {
        navigate('/dashboard', true);
      }
    } else {
      if (pathname !== '/login' && pathname !== '/register') {
        navigate('/login', true);
      }
    }
  }, [isCheckingSession, user, token, pathname, navigate]);

  const handleLogin = async (payload: LoginRequest) => {
    const tokens = await loginUser(payload);
    const claims = await validateSession(tokens.accessToken);
    if (!claims.valid) {
      throw new Error('No se pudo validar la sesión iniciada.');
    }
    localStorage.setItem(TOKEN_STORAGE_KEY, tokens.accessToken);
    setToken(tokens.accessToken);
    setUser(claims);
    navigate('/dashboard', true);
  };

  // Post-registro: NO guardar token ni redirigir automáticamente al dashboard
  const handleRegister = async (payload: RegisterRequest) => {
    await registerUser(payload);
  };

  const handleLogout = async () => {
    const currentToken = token;
    clearSession();
    navigate('/login', true);

    if (currentToken) {
      try {
        await logoutUser(currentToken);
      } catch {
        // Sesión local ya cerrada incluso si el token expiró
      }
    }
  };

  const handleSessionExpired = useCallback(() => {
    clearSession();
    navigate('/login', true);
  }, [clearSession, navigate]);

  if (isCheckingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-slate-200">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 shadow-lg shadow-indigo-500/20">
          <Building2 className="h-6 w-6 text-white" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          <span>Verificando sesión...</span>
        </div>
      </div>
    );
  }

  const isAuthenticated = Boolean(user && token);

  if (!isAuthenticated) {
    if (pathname === '/register') {
      return (
        <RegisterPage
          onRegister={handleRegister}
          onNavigateLogin={() => navigate('/login')}
        />
      );
    }

    return (
      <LoginPage
        onLogin={handleLogin}
        onNavigateRegister={() => navigate('/register')}
      />
    );
  }

  return (
    <DashboardPage
      user={user!}
      token={token!}
      onLogout={handleLogout}
      onSessionExpired={handleSessionExpired}
    />
  );
}

export default App;
