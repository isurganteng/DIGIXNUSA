export const VISITOR_TOKEN_KEY = 'digixnusa.visitor.token';

export class VisitorApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'VisitorApiError';
    this.status = status;
    this.code = code;
  }
}

export interface VisitorUser {
  userId: string;
  email: string;
  fullName: string | null;
  role: string;
  status: string;
}

export interface AuthResponse {
  token: string;
  user: VisitorUser;
}

export interface VisitorProfile {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  status: string;
  created_at: string;
  phone_number: string | null;
  phone_verified_at: string | null;
  display_name: string | null;
}

export interface ConsentRow {
  consent_id: string;
  channel: 'WHATSAPP' | 'EMAIL' | 'SMS';
  consent_status: 'GRANTED' | 'REVOKED';
  consent_text_version: string | null;
  consented_at: string;
  revoked_at: string | null;
  source: string | null;
}

export interface ClaimRow {
  verification_id: string;
  external_order_ref: string | null;
  verification_method: string;
  proof_reference: string | null;
  verification_status: string;
  verified_at: string | null;
  created_at: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  product_id: string | null;
  product_name: string | null;
  channel_name: string;
  channel_type: string;
  review_id: string | null;
}

export interface VisitorReview {
  review_id: string;
  rating: number;
  review_text: string | null;
  moderation_status: string;
  moderation_notes: string | null;
  published_at: string | null;
  created_at: string;
  store_id: string | null;
  store_name: string | null;
  product_id: string | null;
  product_name: string | null;
}

export interface PublicChannel {
  channel_id: string;
  channel_code: string;
  channel_name: string;
  channel_type: string;
}

export interface StoreOption {
  store_id: string;
  store_name: string;
  slug: string;
}

export interface ProductOption {
  product_id: string;
  product_name: string;
}

interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store',
    });
  } catch {
    throw new VisitorApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server.');
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new VisitorApiError(
      response.status,
      data?.error ?? 'REQUEST_FAILED',
      data?.message ?? 'Permintaan gagal diproses.',
    );
  }
  return data as T;
}

async function uploadProof(token: string, file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append('file', file);

  let response: Response;
  try {
    response = await fetch('/api/v1/visitor/uploads', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new VisitorApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server.');
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new VisitorApiError(
      response.status,
      data?.error ?? 'UPLOAD_FAILED',
      data?.message ?? 'Gagal mengunggah bukti.',
    );
  }
  return data as { url: string };
}

export const visitorApi = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),

  register: (body: {
    email: string;
    password: string;
    fullName: string;
    phoneNumber?: string;
    marketingOptIn?: boolean;
  }) => request<AuthResponse>('/auth/register', { method: 'POST', body }),

  profile: (token: string) => request<VisitorProfile>('/api/v1/visitor/profile', { token }),

  updateProfile: (
    token: string,
    body: { fullName?: string; phoneNumber?: string | null; displayName?: string | null },
  ) =>
    request<VisitorProfile>('/api/v1/visitor/profile', {
      method: 'PATCH',
      body,
      token,
    }),

  consents: (token: string) => request<{ data: ConsentRow[] }>('/api/v1/visitor/consents', { token }),

  setConsent: (token: string, channel: string, status: 'GRANTED' | 'REVOKED') =>
    request<ConsentRow>('/api/v1/visitor/consents', {
      method: 'POST',
      body: { channel, status, source: 'account' },
      token,
    }),

  claims: (token: string) =>
    request<Paginated<ClaimRow>>('/api/v1/visitor/purchase-verifications', { token }),

  createClaim: (
    token: string,
    body: {
      storeId: string;
      productId?: string | null;
      channelId: string;
      externalOrderRef?: string | null;
      proofReference?: string | null;
    },
  ) =>
    request<{ verification_id: string }>('/api/v1/visitor/purchase-verifications', {
      method: 'POST',
      body,
      token,
    }),

  reviews: (token: string) =>
    request<Paginated<VisitorReview>>('/api/v1/visitor/reviews', { token }),

  createReview: (
    token: string,
    body: { verificationId: string; rating: number; reviewText?: string; target: 'STORE' | 'PRODUCT' },
  ) =>
    request<{ review_id: string }>('/api/v1/visitor/reviews', {
      method: 'POST',
      body,
      token,
    }),

  uploadProof,

  channels: () =>
    request<{ data: PublicChannel[] }>('/api/v1/catalog/channels'),

  stores: () =>
    request<Paginated<StoreOption>>('/api/v1/catalog/stores?limit=100'),

  products: (storeSlug: string) =>
    request<Paginated<ProductOption>>(
      `/api/v1/catalog/products?storeSlug=${encodeURIComponent(storeSlug)}&limit=100`,
    ),
};
