export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { MapPin, Store } from 'lucide-react';
import { catalog } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { MarketCard } from '@/components/cards';

export const metadata: Metadata = {
  title: 'Pasar & Denah',
  description: 'Direktori pasar digital beserta denah kios dan daftar toko.',
};

export default async function MarketsPage() {
  const markets = await catalog.markets();
  const totalStores = markets.data.reduce((sum, market) => sum + Number(market.store_count), 0);

  return (
    <div className="container page-shell">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <span>Pasar</span>
      </nav>

      <header className="page-head">
        <div>
          <span className="eyebrow">Peta katalog</span>
          <h1>Pasar & denah kios</h1>
          <p>
            {formatNumber(markets.data.length)} pasar dengan {formatNumber(totalStores)} toko.
            Buka pasar untuk melihat denah lantai dan posisi kios.
          </p>
        </div>
      </header>

      {markets.data.length === 0 ? (
        <div className="empty-state">
          <Store size={38} />
          <h2>Belum ada pasar aktif</h2>
          <p>Pasar yang dipublikasikan akan muncul di sini.</p>
        </div>
      ) : (
        <div className="market-grid">
          {markets.data.map((market) => (
            <MarketCard key={market.market_id} market={market} />
          ))}
        </div>
      )}

      <section className="container section flush">
        <div className="info-banner">
          <MapPin size={20} />
          <div>
            <strong>Denah kios berbasis polygon</strong>
            <p>
              Setiap unit digambar sebagai polygon pada denah lantai, sehingga
              pembeli dapat melihat posisi kios sebelum datang atau memesan.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
