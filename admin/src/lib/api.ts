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

export interface UploadResult {
  url: string;
  path: string;
  mimeType: string;
  size: number;
}

async function uploadFile<T>(path: string, token: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);

  let response: Response;
  try {
    response = await fetch(`${ORIGIN}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server API.');
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error ?? 'UPLOAD_FAILED',
      data?.message ?? 'Gagal mengunggah file.',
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
  verifications: { pending: number; verified: number };
  billing: {
    catalogOutstanding: number;
    catalogPaid: number;
    internetOutstanding: number;
    internetPaid: number;
  };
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

export interface CategoryRow {
  category_id: string;
  category_name: string;
  slug: string;
}

export interface ChannelRow {
  channel_id: string;
  channel_code: string;
  channel_name: string;
  channel_type: string;
  status: string;
}

export interface OperatorRow {
  operator_id: string;
  operator_name: string;
  operator_type: string;
  contact_name: string | null;
  contact_phone: string | null;
  status: string;
}

export interface MerchantStoreRow {
  store_id: string;
  store_name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  status: string;
  published_at: string | null;
  market_id: string;
  market_name: string;
  market_slug: string;
  unit_code: string | null;
  product_count: string | number;
  merchant_count: string | number;
}

export interface StoreChannel {
  store_channel_id: string;
  store_id: string;
  channel_id: string;
  operator_id: string | null;
  route_type: string | null;
  bot_flow_code: string | null;
  destination_number: string | null;
  external_url: string | null;
  is_active: boolean;
  priority: number;
  channel_code: string;
  channel_name: string;
  channel_type: string;
  operator_name: string | null;
}

export interface MerchantStoreDetail extends MerchantStoreRow {
  unit_id: string | null;
  unit_name: string | null;
  floor_name: string | null;
  orderingChannels: StoreChannel[];
}

export interface MerchantProductRow {
  product_id: string;
  store_id: string;
  category_id: string | null;
  sku: string | null;
  product_name: string;
  description: string | null;
  unit: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  store_name: string;
  store_slug: string;
  image_url: string | null;
  retail_price: string | number | null;
}

export interface ProductImageRow {
  image_id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

export interface ProductPriceRow {
  price_id: string;
  price_type: string;
  amount: string | number;
  currency: string;
  minimum_quantity: string | number;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
}

export interface PriceHistoryRow {
  history_id: string;
  price_id: string | null;
  price_type: string;
  old_amount: string | number | null;
  new_amount: string | number;
  changed_by: string | null;
  changed_at: string;
}

export interface MerchantProductDetail extends MerchantProductRow {
  market_id: string;
  category_name: string | null;
  images: ProductImageRow[];
  prices: ProductPriceRow[];
  priceHistory: PriceHistoryRow[];
}

export interface ReviewRow {
  review_id: string;
  rating: number;
  review_text: string | null;
  moderation_status: string;
  moderation_notes: string | null;
  moderated_at: string | null;
  published_at: string | null;
  created_at: string;
  user_id: string;
  email: string;
  full_name: string | null;
  store_id: string | null;
  store_name: string | null;
  store_slug: string | null;
  product_id: string | null;
  product_name: string | null;
  verification_id: string;
  verification_status: string;
}

export interface VerificationRow {
  verification_id: string;
  external_order_ref: string | null;
  verification_method: string;
  proof_reference: string | null;
  verification_status: string;
  verified_at: string | null;
  created_at: string;
  user_id: string;
  email: string;
  full_name: string | null;
  store_id: string;
  store_name: string;
  store_slug: string;
  product_id: string | null;
  product_name: string | null;
  channel_name: string;
  channel_type: string;
  verified_by_email: string | null;
}

export interface SubscriptionRow {
  subscription_id: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  package_id: string;
  package_name: string;
  billing_period: string;
  price: string | number;
  status: string;
  start_at: string;
  end_at: string | null;
  next_billing_at: string | null;
  invoice_count: string | number;
  outstanding_total: string | number;
  service_count?: string | number;
  bandwidth_down_mbps?: string | number;
  bandwidth_up_mbps?: string | number;
}

export interface InvoiceRow {
  invoice_id: string;
  invoice_number: string;
  amount: string | number;
  tax_amount: string | number;
  total_amount: string | number;
  status: string;
  issued_at: string | null;
  due_at: string | null;
  paid_at: string | null;
  created_at: string;
  subscription_id: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  package_name: string;
  billing_period: string;
  invoice_type: 'CATALOG' | 'INTERNET';
}

export interface NotificationRow {
  notification_id: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  template: string;
  subject: string | null;
  status: string;
  attempts: number;
  last_error: string | null;
  scheduled_at: string;
  sent_at: string | null;
  created_at: string;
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

  categories: () => request<{ data: CategoryRow[] }>('/api/v1/catalog/categories'),

  operators: (token: string) =>
    request<{ data: OperatorRow[] }>('/api/v1/merchant/operators', { token }),

  channels: (token: string) =>
    request<{ data: ChannelRow[] }>('/api/v1/merchant/channels', { token }),

  merchantStores: (token: string) =>
    request<{ data: MerchantStoreRow[] }>('/api/v1/merchant/stores', { token }),

  merchantStore: (token: string, storeId: string) =>
    request<MerchantStoreDetail>(`/api/v1/merchant/stores/${storeId}`, { token }),

  updateMerchantStore: (token: string, storeId: string, body: Record<string, unknown>) =>
    request(`/api/v1/merchant/stores/${storeId}`, { method: 'PATCH', token, body }),

  storeChannels: (token: string, storeId: string) =>
    request<{ data: StoreChannel[] }>(`/api/v1/merchant/stores/${storeId}/ordering-channels`, {
      token,
    }),

  addChannel: (token: string, storeId: string, body: Record<string, unknown>) =>
    request<StoreChannel>(`/api/v1/merchant/stores/${storeId}/ordering-channels`, {
      method: 'POST',
      token,
      body,
    }),

  updateChannel: (token: string, storeChannelId: string, body: Record<string, unknown>) =>
    request<StoreChannel>(`/api/v1/merchant/ordering-channels/${storeChannelId}`, {
      method: 'PATCH',
      token,
      body,
    }),

  merchantProducts: (
    token: string,
    params: { storeId?: string; status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<MerchantProductRow>>(
      `/api/v1/merchant/products${qs(params)}`,
      { token },
    ),

  merchantProduct: (token: string, productId: string) =>
    request<MerchantProductDetail>(`/api/v1/merchant/products/${productId}`, { token }),

  createMerchantProduct: (token: string, body: Record<string, unknown>) =>
    request<MerchantProductDetail>('/api/v1/merchant/products', {
      method: 'POST',
      token,
      body,
    }),

  updateMerchantProduct: (token: string, productId: string, body: Record<string, unknown>) =>
    request<MerchantProductDetail>(`/api/v1/merchant/products/${productId}`, {
      method: 'PATCH',
      token,
      body,
    }),

  archiveMerchantProduct: (token: string, productId: string) =>
    request(`/api/v1/merchant/products/${productId}`, { method: 'DELETE', token }),

  addProductImage: (token: string, productId: string, body: Record<string, unknown>) =>
    request<ProductImageRow>(`/api/v1/merchant/products/${productId}/images`, {
      method: 'POST',
      token,
      body,
    }),

  deleteProductImage: (token: string, productId: string, imageId: string) =>
    request(`/api/v1/merchant/products/${productId}/images/${imageId}`, {
      method: 'DELETE',
      token,
    }),

  productPrices: (token: string, productId: string) =>
    request<{ data: ProductPriceRow[] }>(`/api/v1/merchant/products/${productId}/prices`, {
      token,
    }),

  addProductPrice: (token: string, productId: string, body: Record<string, unknown>) =>
    request<ProductPriceRow>(`/api/v1/merchant/products/${productId}/prices`, {
      method: 'POST',
      token,
      body,
    }),

  updateProductPrice: (token: string, priceId: string, body: Record<string, unknown>) =>
    request<ProductPriceRow>(`/api/v1/merchant/prices/${priceId}`, {
      method: 'PATCH',
      token,
      body,
    }),

  deactivateProductPrice: (token: string, priceId: string) =>
    request<ProductPriceRow>(`/api/v1/merchant/prices/${priceId}`, {
      method: 'DELETE',
      token,
    }),

  priceHistory: (token: string, productId: string) =>
    request<{ data: PriceHistoryRow[] }>(
      `/api/v1/merchant/products/${productId}/price-history`,
      { token },
    ),

  uploadImage: (token: string, file: File) =>
    uploadFile<UploadResult>('/api/v1/merchant/uploads', token, file),

  reviews: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) => request<Paginated<ReviewRow>>(`/api/v1/admin/reviews${qs(params)}`, { token }),

  moderateReview: (
    token: string,
    reviewId: string,
    body: { status: string; notes?: string },
  ) =>
    request(`/api/v1/admin/reviews/${reviewId}/moderate`, {
      method: 'PATCH',
      token,
      body,
    }),

  verifications: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<VerificationRow>>(
      `/api/v1/admin/purchase-verifications${qs(params)}`,
      { token },
    ),

  updateVerification: (token: string, verificationId: string, status: string) =>
    request(`/api/v1/admin/purchase-verifications/${verificationId}`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  catalogSubscriptions: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<SubscriptionRow>>(
      `/api/v1/admin/catalog-subscriptions${qs(params)}`,
      { token },
    ),

  internetSubscriptions: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<SubscriptionRow>>(
      `/api/v1/admin/internet-subscriptions${qs(params)}`,
      { token },
    ),

  updateCatalogSubscription: (token: string, subscriptionId: string, status: string) =>
    request(`/api/v1/admin/catalog-subscriptions/${subscriptionId}`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  updateInternetSubscription: (token: string, subscriptionId: string, status: string) =>
    request(`/api/v1/admin/internet-subscriptions/${subscriptionId}`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  createCatalogInvoice: (
    token: string,
    subscriptionId: string,
    body: Record<string, unknown>,
  ) =>
    request(`/api/v1/admin/catalog-subscriptions/${subscriptionId}/invoices`, {
      method: 'POST',
      token,
      body,
    }),

  createInternetInvoice: (
    token: string,
    subscriptionId: string,
    body: Record<string, unknown>,
  ) =>
    request(`/api/v1/admin/internet-subscriptions/${subscriptionId}/invoices`, {
      method: 'POST',
      token,
      body,
    }),

  catalogInvoices: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<InvoiceRow>>(`/api/v1/admin/catalog-invoices${qs(params)}`, {
      token,
    }),

  internetInvoices: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<InvoiceRow>>(`/api/v1/admin/internet-invoices${qs(params)}`, {
      token,
    }),

  updateCatalogInvoice: (token: string, invoiceId: string, status: string) =>
    request(`/api/v1/admin/catalog-invoices/${invoiceId}`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  updateInternetInvoice: (token: string, invoiceId: string, status: string) =>
    request(`/api/v1/admin/internet-invoices/${invoiceId}`, {
      method: 'PATCH',
      token,
      body: { status },
    }),

  notifications: (
    token: string,
    params: { status?: string; q?: string; page?: number; limit?: number },
  ) =>
    request<Paginated<NotificationRow>>(`/api/v1/admin/notifications${qs(params)}`, {
      token,
    }),

  retryNotification: (token: string, notificationId: string) =>
    request(`/api/v1/admin/notifications/${notificationId}/retry`, {
      method: 'POST',
      token,
    }),

  markets: () => request<{ data: MarketRow[] }>('/api/v1/catalog/markets'),
};
