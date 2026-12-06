export const TOKEN_KEY = 'digixnusa.admin.token';

const ORIGIN = (import.meta.env.VITE_API_ORIGIN as string | undefined) ?? '';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface AdminUser {
  userId: string;
  email: string;
  fullName: string | null;
  role: string;
  status: string;
}

export interface LoginResponse {
  token: string;
  tokenType: string;
  expiresIn: string;
  user: AdminUser;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${ORIGIN}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server API.');
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error ?? 'REQUEST_FAILED',
      data?.message ?? 'Permintaan gagal diproses.',
      data?.details,
    );
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const result = search.toString();
  return result ? `?${result}` : '';
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

export interface AdminStats {
  users: { total: number; admins: number; merchants: number; visitors: number; operators: number };
  stores: { total: number; active: number; draft: number; suspended: number };
  products: { total: number; active: number };
  markets: { total: number; active: number };
  merchants: { total: number; verified: number; pending: number };
  reviews: { pending: number; approved: number };
  subscriptions: { catalogActive: number; internetActive: number };
  recentStores: Array<{
    store_id: string;
    store_name: string;
    slug: string;
    status: string;
    created_at: string;
    market_name: string;
    unit_code: string | null;
    product_count: string | number;
  }>;
  recentUsers: Array<{
    user_id: string;
    email: string;
    full_name: string | null;
    role: string;
    status: string;
    created_at: string;
  }>;
}

export interface AdminStore {
  store_id: string;
  store_name: string;
  slug: string;
  status: string;
  market_name: string;
  unit_code: string | null;
  product_count: string | number;
  subscription_status: string | null;
  created_at: string;
  published_at: string | null;
}

export interface AdminUserRow {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  status: string;
  email_verified_at: string | null;
  created_at: string;
}

export interface MerchantRow {
  merchant_id: string;
  user_id: string;
  merchant_name: string;
  phone_number: string | null;
  identity_status: string;
  status: string;
  email: string;
  full_name: string | null;
  store_count: string | number;
}

export interface MarketRow {
  market_id: string;
  name: string;
  slug: string;
  address: string | null;
  city: string | null;
  province: string | null;
  store_count: string | number;
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: { email, password } }),

  me: (token: string) => request<AdminUser>('/auth/me', { token }),

  stats: (token: string) => request<AdminStats>('/api/v1/admin/stats', { token }),

  stores: (
    token: string,
    params: { q?: string; status?: string; page?: number; limit?: number },
  ) => request<Paginated<AdminStore>>(`/api/v1/admin/stores${qs(params)}`, { token }),

  updateStoreStatus: (token: string, storeId: string, status: string) =>
    request(`/api/v1/admin/stores/${storeId}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  users: (
    token: string,
    params: { q?: string; role?: string; status?: string; page?: number; limit?: number },
  ) => request<Paginated<AdminUserRow>>(`/api/v1/admin/users${qs(params)}`, { token }),

  createUser: (
    token: string,
    body: { email: string; password: string; fullName?: string; role: string },
  ) => request('/api/v1/admin/users', { method: 'POST', token, body }),

  updateUserStatus: (token: string, userId: string, status: string) =>
    request(`/api/v1/admin/users/${userId}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  merchants: (token: string) =>
    request<{ data: MerchantRow[] }>('/api/v1/admin/merchants', { token }),

  createMerchant: (
    token: string,
    body: {
      userId: string;
      merchantName: string;
      phoneNumber?: string;
      identityStatus: string;
    },
  ) => request('/api/v1/admin/merchants', { method: 'POST', token, body }),

  markets: () => request<{ data: MarketRow[] }>('/api/v1/catalog/markets'),
};
