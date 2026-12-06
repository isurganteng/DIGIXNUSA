import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');

interface ListResponse<T> {
  data: T[];
  meta?: { total: number };
}

async function fetchList<T>(path: string): Promise<T[]> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return [];
    const body = (await response.json()) as ListResponse<T>;
    return body.data ?? [];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [markets, stores, products] = await Promise.all([
    fetchList<{ slug: string }>('/api/v1/catalog/markets'),
    fetchList<{ slug: string }>('/api/v1/catalog/stores?limit=100'),
    fetchList<{ product_id: string }>('/api/v1/catalog/products?limit=100'),
  ]);

  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/products`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/stores`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/markets`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
  ];

  const marketEntries: MetadataRoute.Sitemap = markets.map((market) => ({
    url: `${SITE_URL}/markets/${market.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const storeEntries: MetadataRoute.Sitemap = stores.map((store) => ({
    url: `${SITE_URL}/stores/${store.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const productEntries: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${SITE_URL}/products/${product.product_id}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.6,
  }));

  return [...staticEntries, ...marketEntries, ...storeEntries, ...productEntries];
}
