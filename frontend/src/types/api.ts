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

export type InvoiceStatus = 'PENDING' | 'CONFIRMED' | 'COMPENSATED' | 'PAID';

export interface Invoice {
  id: string;
  propertyId: string;
  userId: string;
  amount: number;
  description?: string | null;
  meterReadingId?: string | null;
  status: InvoiceStatus;
  compensationReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInvoiceInput {
  propertyId: string;
  amount: number;
  description?: string;
  meterReadingId?: string;
}

export type MeterType = 'ELECTRICITY' | 'WATER' | 'TEMPERATURE';

export type AlertLevel = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface MeterReading {
  id: string;
  propertyId: string;
  deviceId: string;
  meterType: MeterType;
  value: number;
  unit: string;
  alertLevel: AlertLevel;
  recordedAt: string;
}

export interface IngestReadingPayload {
  propertyId: string;
  deviceId: string;
  meterType: MeterType;
  value: number;
  unit?: string;
}

export interface BackendErrorResponse {
  error?: string;
  message?: string;
  details?: Record<string, string>;
  timestamp?: string;
}
