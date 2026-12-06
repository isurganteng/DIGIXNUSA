export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { Search, Store } from 'lucide-react';
import { catalog } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { StoreCard } from '@/components/cards';

export const metadata: Metadata = {
  title: 'Toko',
  description: 'Direktori toko dan kios dari pasar digital Nusantara.',
};

interface SearchParams {
  q?: string;
  market?: string;
  page?: string;
}

function buildHref(params: { q?: string; market?: string }, page?: number): string {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.market) search.set('market', params.market);
  if (page && page > 1) search.set('page', String(page));
  const query = search.toString();
  return query ? `/stores?${query}` : '/stores';
}

export default async function StoresPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const markets = await catalog.markets();
  const market = markets.data.find((item) => item.slug === params.market);

  const stores = await catalog.stores({
    q,
    marketId: market?.market_id,
    page,
    limit: 12,
  });

  const totalPages = Math.max(1, Math.ceil(stores.meta.total / stores.meta.limit));

  return (
    <div className="container page-shell">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <span>Toko</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Direktori toko</span>
          <h1>Toko di pasar digital</h1>
          <p>
            {formatNumber(stores.meta.total)} toko aktif
            {market ? ` di ${market.name}` : ''}. Buka halaman toko untuk melihat
            produk dan kanal pemesanan.
          </p>
        </div>
      </header>

      <form className="filter-bar" action="/stores" method="get">
        <div className="filter-search">
          <Search size={17} />
          <input
            type="search"
            name="q"
            defaultValue={q ?? ''}
            placeholder="Cari nama toko…"
          />
        </div>
        <label className="filter-select">
          <Store size={15} />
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
          Cari toko
        </button>
        {(q || params.market) && (
          <Link href="/stores" className="btn btn-ghost">
            Reset
          </Link>
        )}
      </form>

      {stores.data.length === 0 ? (
        <div className="empty-state">
          <Store size={38} />
          <h2>Toko tidak ditemukan</h2>
          <p>Coba kata kunci lain atau pilih pasar yang berbeda.</p>
          <Link href="/stores" className="btn btn-primary">
            Lihat semua toko
          </Link>
        </div>
      ) : (
        <>
          <div className="store-grid">
            {stores.data.map((store) => (
              <StoreCard key={store.store_id} store={store} />
            ))}
          </div>

          {totalPages > 1 ? (
            <nav className="pagination" aria-label="Navigasi halaman">
              {page > 1 ? (
                <Link
                  href={buildHref({ q, market: params.market }, page - 1)}
                  className="btn btn-outline btn-sm"
                >
                  Sebelumnya
                </Link>
              ) : (
                <span className="btn btn-outline btn-sm disabled">Sebelumnya</span>
              )}
              <span className="page-info">
                Halaman {page} dari {totalPages}
              </span>
              {page < totalPages ? (
                <Link
                  href={buildHref({ q, market: params.market }, page + 1)}
                  className="btn btn-outline btn-sm"
                >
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
