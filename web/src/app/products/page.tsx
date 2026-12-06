export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { PackageSearch, Search, SlidersHorizontal } from 'lucide-react';
import { catalog } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { ProductCard } from '@/components/cards';

export const metadata: Metadata = {
  title: 'Katalog Produk',
  description: 'Cari produk dari toko dan kios pasar digital Nusantara.',
};

interface SearchParams {
  q?: string;
  category?: string;
  market?: string;
  page?: string;
}

function buildHref(
  params: { q?: string; category?: string; market?: string },
  page?: number,
): string {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.category) search.set('category', params.category);
  if (params.market) search.set('market', params.market);
  if (page && page > 1) search.set('page', String(page));
  const query = search.toString();
  return query ? `/products?${query}` : '/products';
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const [categories, markets] = await Promise.all([catalog.categories(), catalog.markets()]);

  const category = categories.data.find((item) => item.slug === params.category);
  const market = markets.data.find((item) => item.slug === params.market);

  const products = await catalog.products({
    q,
    categoryId: category?.category_id,
    marketId: market?.market_id,
    page,
    limit: 12,
  });

  const totalPages = Math.max(1, Math.ceil(products.meta.total / products.meta.limit));
  const filterState = { q, category: params.category, market: params.market };

  return (
    <div className="container page-shell">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <span>Katalog</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Katalog produk</span>
          <h1>{q ? `Hasil untuk “${q}”` : 'Semua produk'}</h1>
          <p>
            {formatNumber(products.meta.total)} produk dari toko pasar digital.
            {category ? ` Kategori: ${category.category_name}.` : ''}
            {market ? ` Pasar: ${market.name}.` : ''}
          </p>
        </div>
      </header>

      <form className="filter-bar" action="/products" method="get">
        <div className="filter-search">
          <Search size={17} />
          <input
            type="search"
            name="q"
            defaultValue={q ?? ''}
            placeholder="Cari nama produk atau toko…"
          />
        </div>
        <label className="filter-select">
          <SlidersHorizontal size={15} />
          <select name="category" defaultValue={params.category ?? ''} aria-label="Kategori">
            <option value="">Semua kategori</option>
            {categories.data.map((item) => (
              <option key={item.category_id} value={item.slug}>
                {item.category_name}
              </option>
            ))}
          </select>
        </label>
        <label className="filter-select">
          <select name="market" defaultValue={params.market ?? ''} aria-label="Pasar">
            <option value="">Semua pasar</option>
            {markets.data.map((item) => (
              <option key={item.market_id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          Terapkan
        </button>
        {(q || params.category || params.market) && (
          <Link href="/products" className="btn btn-ghost">
            Reset
          </Link>
        )}
      </form>

      {categories.data.length > 0 ? (
        <div className="chip-row">
          <Link
            href={buildHref({ q, market: params.market })}
            className={`chip ${!params.category ? 'active' : ''}`}
          >
            Semua
          </Link>
          {categories.data.map((item) => (
            <Link
              key={item.category_id}
              href={buildHref({ q, market: params.market, category: item.slug })}
              className={`chip ${params.category === item.slug ? 'active' : ''}`}
            >
              {item.category_name}
            </Link>
          ))}
        </div>
      ) : null}

      {products.data.length === 0 ? (
        <div className="empty-state">
          <PackageSearch size={38} />
          <h2>Produk tidak ditemukan</h2>
          <p>Coba kata kunci lain atau hapus filter kategori dan pasar.</p>
          <Link href="/products" className="btn btn-primary">
            Lihat semua produk
          </Link>
        </div>
      ) : (
        <>
          <div className="product-grid">
            {products.data.map((product) => (
              <ProductCard key={product.product_id} product={product} />
            ))}
          </div>

          {totalPages > 1 ? (
            <nav className="pagination" aria-label="Navigasi halaman">
              {page > 1 ? (
                <Link href={buildHref(filterState, page - 1)} className="btn btn-outline btn-sm">
                  Sebelumnya
                </Link>
              ) : (
                <span className="btn btn-outline btn-sm disabled">Sebelumnya</span>
              )}
              <span className="page-info">
                Halaman {page} dari {totalPages}
              </span>
              {page < totalPages ? (
                <Link href={buildHref(filterState, page + 1)} className="btn btn-outline btn-sm">
                  Berikutnya
                </Link>
              ) : (
                <span className="btn btn-outline btn-sm disabled">Berikutnya</span>
              )}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
