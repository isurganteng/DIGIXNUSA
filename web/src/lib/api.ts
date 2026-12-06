export const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung ke server katalog.');
  }

  if (!response.ok) {
    let message = 'Permintaan gagal diproses.';
    let code = 'REQUEST_FAILED';
    try {
      const body = await response.json();
      message = body?.message ?? message;
      code = body?.error ?? code;
    } catch {
      /* ignore non-JSON error body */
    }
    throw new ApiError(response.status, code, message);
  }

  return (await response.json()) as T;
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const result = search.toString();
  return result ? `?${result}` : '';
}

// ---------------------------------------------------------------------------
// Types (API returns snake_case database columns)
// ---------------------------------------------------------------------------
export interface Category {
  category_id: string;
  parent_category_id: string | null;
  category_name: string;
  slug: string;
  sort_order: number;
}

export interface Market {
  market_id: string;
  name: string;
  slug: string;
  address: string | null;
  city: string | null;
  province: string | null;
  store_count: string | number;
}

export interface StoreSummary {
  store_id: string;
  store_name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  status: string;
  market_id: string;
  market_name: string;
  market_slug: string;
  unit_code: string | null;
  product_count: string | number;
  min_retail_price: string | number | null;
}

export interface ProductSummary {
  product_id: string;
  product_name: string;
  sku: string | null;
  unit: string | null;
  description: string | null;
  store_id: string;
  store_name: string;
  store_slug: string;
  logo_url: string | null;
  category_id: string | null;
  category_name: string | null;
  image_url: string | null;
  retail_price: string | number | null;
  promo_price: string | number | null;
  currency: string | null;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

export interface ProductImage {
  image_id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

export interface ProductPrice {
  price_id: string;
  price_type: 'RETAIL' | 'WHOLESALE' | 'PROMO' | 'SPECIAL';
  amount: string | number;
  currency: string;
  minimum_quantity: string | number;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
}

export interface ProductDetail {
  product_id: string;
  product_name: string;
  sku: string | null;
  unit: string | null;
  description: string | null;
  status: string;
  store_id: string;
  store_name: string;
  store_slug: string;
  logo_url: string | null;
  store_description: string | null;
  market_id: string;
  market_name: string;
  market_slug: string;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  unit_code: string | null;
  floor_name: string | null;
  images: ProductImage[];
  prices: ProductPrice[];
  reviews: { review_count: number | string; average_rating: number | string };
}

export interface OrderingChannel {
  store_channel_id: string;
  route_type: string | null;
  bot_flow_code: string | null;
  destination_number: string | null;
  external_url: string | null;
  priority: number;
  channel_id: string;
  channel_code: string;
  channel_name: string;
  channel_type: string;
  operator_id: string | null;
  operator_name: string | null;
  redirectUrl: string | null;
}

export interface StoreDetail {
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
  market_address: string | null;
  city: string | null;
  province: string | null;
  unit_id: string | null;
  unit_code: string | null;
  unit_name: string | null;
  floor_id: string | null;
  floor_name: string | null;
  level_no: number | null;
  orderingChannels: OrderingChannel[];
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface MapUnit {
  unitId: string;
  unitCode: string;
  unitName: string | null;
  unitType: string;
  status: string;
  areaSqm: string | number | null;
  geometry: GeoPolygon | null;
}

export interface MapFloor {
  floorId: string;
  floorName: string;
  levelNo: number;
  map: {
    mapId: string;
    mapName: string | null;
    mapVersion: string;
    mapAssetUrl: string | null;
    coordinateSystem: string;
  } | null;
  units: MapUnit[];
}

export interface MarketMap {
  marketId: string;
  marketName: string;
  floors: MapFloor[];
}

export interface MarketDetail {
  market_id: string;
  name: string;
  slug: string;
  address: string | null;
  city: string | null;
  province: string | null;
  status: string;
  floors: Array<{
    floor_id: string;
    floor_name: string;
    level_no: number;
    description: string | null;
    sort_order: number;
    maps: Array<{
      mapId: string;
      mapName: string | null;
      mapVersion: string;
      mapAssetUrl: string | null;
      coordinateSystem: string;
      isActive: boolean;
    }>;
    unit_count: string | number;
  }>;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export const catalog = {
  categories: () => apiFetch<{ data: Category[] }>('/api/v1/catalog/categories'),

  markets: () => apiFetch<{ data: Market[] }>('/api/v1/catalog/markets'),

  market: (slug: string) => apiFetch<MarketDetail>(`/api/v1/catalog/markets/${encodeURIComponent(slug)}`),

  marketMap: (slug: string, floorId?: string) =>
    apiFetch<MarketMap>(
      `/api/v1/catalog/markets/${encodeURIComponent(slug)}/map${qs({ floorId })}`,
    ),

  stores: (params: { q?: string; marketId?: string; page?: number; limit?: number }) =>
    apiFetch<Paginated<StoreSummary>>(`/api/v1/catalog/stores${qs(params)}`),

  store: (slug: string) =>
    apiFetch<StoreDetail>(`/api/v1/catalog/stores/${encodeURIComponent(slug)}`),

  products: (params: {
    q?: string;
    storeSlug?: string;
    categoryId?: string;
    marketId?: string;
    page?: number;
    limit?: number;
  }) => apiFetch<Paginated<ProductSummary>>(`/api/v1/catalog/products${qs(params)}`),

  product: (productId: string) =>
    apiFetch<ProductDetail>(`/api/v1/catalog/products/${encodeURIComponent(productId)}`),
};
