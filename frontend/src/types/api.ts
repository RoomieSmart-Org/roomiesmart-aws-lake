export type Role = 'TENANT' | 'LANDLORD' | 'ADMIN';

export type SelectableRole = 'TENANT' | 'LANDLORD';

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  role: SelectableRole;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInSeconds: number;
}

export interface TokenClaims {
  userId: string;
  email: string;
  role: Role;
  valid: boolean;
}

export interface Property {
  id: string;
  title: string;
  description: string;
  price: number;
  city: string;
  address: string;
  rooms: number;
  ownerId: string;
  available: boolean;
  createdAt: string;
}

export interface PropertyPayload {
  title: string;
  description: string;
  price: number;
  city: string;
  address: string;
  rooms: number;
  available: boolean;
}

export interface PropertyFiltersState {
  city: string;
  maxPrice: string;
}

export interface BackendErrorResponse {
  error?: string;
  message?: string;
  details?: Record<string, string>;
  timestamp?: string;
}
