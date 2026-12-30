import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { ApiError } from '../services/api';
import type { RegisterRequest, SelectableRole } from '../types/api';
import {
  PASSWORD_ALLOWED_SYMBOLS,
  validateEmail,
  validatePasswordPolicy,
} from '../utils/validation';

interface RegisterPageProps {
  onRegister: (payload: RegisterRequest) => Promise<void>;
  onNavigateLogin: () => void;
}

export function RegisterPage({
  onRegister,
  onNavigateLogin,
}: RegisterPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<SelectableRole>('LANDLORD');
  const [showPassword, setShowPassword] = useState(false);

  const [touchedSubmit, setTouchedSubmit] = useState(false);
  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);

  const passwordStatus = validatePasswordPolicy(password);

  const validateFullName = (value: string): string | null =>
    value.trim().length > 0 ? null : 'El nombre completo es obligatorio.';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTouchedSubmit(true);
    setSubmitError(null);

    const nextNameError = validateFullName(fullName);
    const nextEmailError = validateEmail(email);
    const nextPasswordValidation = validatePasswordPolicy(password);

    setFullNameError(nextNameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordValidation.error);

    if (nextNameError || nextEmailError || !nextPasswordValidation.isValid) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onRegister({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
      setIsRegistered(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details) {
          if (err.details.fullName) setFullNameError(err.details.fullName);
          if (err.details.email) setEmailError(err.details.email);
          if (err.details.password) setPasswordError(err.details.password);
        }
        if (err.status === 409) {
          setEmailError(err.message);
        }
        setSubmitError(err.message);
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'No se pudo completar el registro.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isRegistered) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <h2 className="mt-5 font-display text-xl font-semibold leading-snug text-slate-900">
            ¡Registro exitoso! Tu cuenta ha sido creada correctamente
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Ya puedes ingresar con tu correo y contraseña para comenzar a usar
            RoomieSmart.
          </p>

          <button
            type="button"
            onClick={onNavigateLogin}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
          >
            Ir al inicio de sesión
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-700 shadow-sm">
            <Building2 className="h-6 w-6 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
            Roomie<span className="text-teal-700">Smart</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Crea tu cuenta como propietario o inquilino
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
                Crear cuenta
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Completa tus datos para comenzar.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </button>
          </div>

          {submitError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="register-fullname"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Nombre completo
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="register-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (fullNameError || touchedSubmit) {
                      setFullNameError(validateFullName(e.target.value));
                    }
                  }}
                  placeholder="Ana Pérez"
                  className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:ring-2 ${
                    fullNameError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-teal-600 focus:ring-teal-600/20'
                  }`}
                />
              </div>
              {fullNameError && (
                <p className="mt-1.5 text-xs text-rose-600">{fullNameError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError || touchedSubmit) {
                      setEmailError(validateEmail(e.target.value));
                    }
                  }}
                  placeholder="ana@roomiesmart.com"
                  className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:ring-2 ${
                    emailError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-teal-600 focus:ring-teal-600/20'
                  }`}
                />
              </div>
              {emailError && (
                <p className="mt-1.5 text-xs text-rose-600">{emailError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPassword(value);
                    const nextValidation = validatePasswordPolicy(value);
                    if (
                      touchedSubmit ||
                      passwordError ||
                      nextValidation.hasWhitespace ||
                      nextValidation.disallowedChars.length > 0
                    ) {
                      setPasswordError(nextValidation.error);
                    }
                  }}
                  placeholder="Ej. Roomie@2026"
                  className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:ring-2 ${
                    passwordError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-teal-600 focus:ring-teal-600/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {passwordError && (
                <p className="mt-1.5 text-xs text-rose-600">{passwordError}</p>
              )}

              <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 text-xs font-medium text-slate-700">
                  Requisitos de contraseña:
                </p>
                <ul className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                  <RequirementItem
                    met={passwordStatus.checks.length}
                    active={password.length > 0}
                    label="8 a 64 caracteres"
                  />
                  <RequirementItem
                    met={passwordStatus.checks.uppercase}
                    active={password.length > 0}
                    label="Al menos 1 mayúscula (A-Z)"
                  />
                  <RequirementItem
                    met={passwordStatus.checks.lowercase}
                    active={password.length > 0}
                    label="Al menos 1 minúscula (a-z)"
                  />
                  <RequirementItem
                    met={passwordStatus.checks.digit}
                    active={password.length > 0}
                    label="Al menos 1 número (0-9)"
                  />
                  <RequirementItem
                    met={passwordStatus.checks.symbol}
                    active={password.length > 0}
                    label={`1 símbolo (${PASSWORD_ALLOWED_SYMBOLS})`}
                  />
                  <RequirementItem
                    met={passwordStatus.checks.allowedCharsOnly}
                    active={password.length > 0}
                    label="Sin espacios ni otros símbolos"
                  />
                </ul>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                Tipo de cuenta
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('LANDLORD')}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                    role === 'LANDLORD'
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                  }`}
                >
                  <div className="font-semibold">Propietario</div>
                  <div className="text-xs text-slate-500">
                    Publica y gestiona
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('TENANT')}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                    role === 'TENANT'
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                  }`}
                >
                  <div className="font-semibold">Inquilino</div>
                  <div className="text-xs text-slate-500">
                    Explora y consulta
                  </div>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creando cuenta...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Crear cuenta
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            ¿Ya tienes una cuenta?{' '}
            <button
              type="button"
              onClick={onNavigateLogin}
              className="font-semibold text-teal-700 transition hover:text-teal-800"
            >
              Inicia sesión aquí
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

interface RequirementItemProps {
  met: boolean;
  active: boolean;
  label: string;
}

function RequirementItem({ met, active, label }: RequirementItemProps) {
  const colorClass = !active
    ? 'text-slate-500'
    : met
      ? 'text-emerald-700'
      : 'text-rose-600';

  return (
    <li className={`flex items-center gap-1.5 ${colorClass}`}>
      {active && met ? (
        <Check className="h-3.5 w-3.5 shrink-0" />
      ) : active && !met ? (
        <X className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
      )}
      <span>{label}</span>
    </li>
  );
}
