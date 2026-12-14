export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;
export const PASSWORD_ALLOWED_SYMBOLS = '@$!%*?&.#_-';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PasswordValidationResult {
  isValid: boolean;
  error: string | null;
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    digit: boolean;
    symbol: boolean;
    allowedCharsOnly: boolean;
  };
  disallowedChars: string[];
  hasWhitespace: boolean;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'El correo electrónico es obligatorio.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Ingresa un correo electrónico con formato válido.';
  }
  return null;
}

export function validatePasswordPolicy(password: string): PasswordValidationResult {
  let hasUpper = false;
  let hasLower = false;
  let hasDigit = false;
  let hasSymbol = false;
  let hasWhitespace = false;
  const disallowedSet = new Set<string>();

  for (const ch of password) {
    const code = ch.codePointAt(0) ?? 0;
    if (/\s/.test(ch)) {
      hasWhitespace = true;
    } else if (code >= 65 && code <= 90) {
      hasUpper = true;
    } else if (code >= 97 && code <= 122) {
      hasLower = true;
    } else if (code >= 48 && code <= 57) {
      hasDigit = true;
    } else if (PASSWORD_ALLOWED_SYMBOLS.includes(ch)) {
      hasSymbol = true;
    } else {
      disallowedSet.add(ch);
    }
  }

  const disallowedChars = Array.from(disallowedSet);
  const lengthOk =
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH;
  const allowedCharsOnly = !hasWhitespace && disallowedChars.length === 0;

  const checks = {
    length: lengthOk,
    uppercase: hasUpper,
    lowercase: hasLower,
    digit: hasDigit,
    symbol: hasSymbol,
    allowedCharsOnly,
  };

  let error: string | null = null;
  if (!password) {
    error = 'La contraseña es obligatoria.';
  } else if (hasWhitespace) {
    error = 'La contraseña no puede contener espacios en blanco.';
  } else if (disallowedChars.length > 0) {
    const formatted = disallowedChars.map((c) => `"${c}"`).join(', ');
    error = `Caracteres no permitidos: ${formatted}. Solo se permiten letras (A-Z, a-z), números (0-9) y los símbolos ${PASSWORD_ALLOWED_SYMBOLS}.`;
  } else if (!lengthOk) {
    error = `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`;
  } else {
    const missing: string[] = [];
    if (!hasUpper) missing.push('1 mayúscula (A-Z)');
    if (!hasLower) missing.push('1 minúscula (a-z)');
    if (!hasDigit) missing.push('1 número (0-9)');
    if (!hasSymbol) missing.push(`1 símbolo permitido (${PASSWORD_ALLOWED_SYMBOLS})`);
    if (missing.length > 0) {
      error = `Falta incluir al menos: ${missing.join(', ')}.`;
    }
  }

  return {
    isValid: error === null,
    error,
    checks,
    disallowedChars,
    hasWhitespace,
  };
}
