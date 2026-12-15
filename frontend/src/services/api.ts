import type {
  AuthTokens,
  BackendErrorResponse,
  LoginRequest,
  Property,
  PropertyPayload,
  RegisterRequest,
  TokenClaims,
} from '../types/api';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: Record<string, string>;

  constructor(
    status: number,
    message: string,
    code?: string,
    details?: Record<string, string>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildFriendlyErrorMessage(
  status: number,
  body: BackendErrorResponse | null
): string {
  if (body?.details && Object.keys(body.details).length > 0) {
    const fieldMessages = Object.values(body.details).join(' • ');
    return `Revisa los datos ingresados: ${fieldMessages}`;
  }

  if (body?.message && body.message.trim().length > 0) {
    return body.message;
  }

  switch (status) {
    case 400:
      return 'Los datos enviados no son válidos. Verifica los campos del formulario.';
    case 401:
      return 'Tu sesión ha expirado o las credenciales son inválidas. Inicia sesión nuevamente.';
    case 403:
      return 'No tienes permisos para realizar esta acción sobre esta propiedad.';
    case 404:
      return 'El recurso solicitado no fue encontrado.';
    case 409:
      return 'Ya existe una cuenta registrada con ese correo electrónico.';
    case 503:
      return 'El servicio no está disponible temporalmente. Intenta de nuevo en unos segundos.';
    default:
      return `Ocurrió un error inesperado (HTTP ${status}).`;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      0,
      'No se pudo conectar con el servidor. Verifica que los microservicios estén activos.'
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const parsedBody = isJson
    ? ((await response.json().catch(() => null)) as unknown)
    : null;

  if (!response.ok) {
    const errorBody = parsedBody as BackendErrorResponse | null;
    throw new ApiError(
      response.status,
      buildFriendlyErrorMessage(response.status, errorBody),
      errorBody?.error,
      errorBody?.details
    );
  }

  return parsedBody as T;
}

function authHeader(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

export async function registerUser(payload: RegisterRequest): Promise<AuthTokens> {
  return request<AuthTokens>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: LoginRequest): Promise<AuthTokens> {
  return request<AuthTokens>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function validateSession(token: string): Promise<TokenClaims> {
  return request<TokenClaims>('/api/v1/auth/validate', {
    method: 'GET',
    headers: authHeader(token),
  });
}

export async function logoutUser(token: string): Promise<void> {
  return request<void>('/api/v1/auth/logout', {
    method: 'POST',
    headers: authHeader(token),
  });
}

export async function fetchProperties(filters?: {
  city?: string;
  maxPrice?: string;
}): Promise<Property[]> {
  const params = new URLSearchParams();
  if (filters?.city && filters.city.trim()) {
    params.set('city', filters.city.trim());
  }
  if (filters?.maxPrice && filters.maxPrice.trim()) {
    params.set('maxPrice', filters.maxPrice.trim());
  }
  const query = params.toString();
  return request<Property[]>(`/api/v1/properties${query ? `?${query}` : ''}`, {
    method: 'GET',
  });
}

export async function createProperty(
  payload: PropertyPayload,
  token: string
): Promise<Property> {
  return request<Property>('/api/v1/properties', {
    method: 'POST',
    headers: authHeader(token),
    body: JSON.stringify(payload),
  });
}

export async function updateProperty(
  id: string,
  payload: PropertyPayload,
  token: string
): Promise<Property> {
  return request<Property>(`/api/v1/properties/${id}`, {
    method: 'PUT',
    headers: authHeader(token),
    body: JSON.stringify(payload),
  });
}

export async function deleteProperty(id: string, token: string): Promise<void> {
  return request<void>(`/api/v1/properties/${id}`, {
    method: 'DELETE',
    headers: authHeader(token),
  });
}
