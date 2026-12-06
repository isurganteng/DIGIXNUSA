import { useEffect, useState } from 'react';
import { Building2, MapPin, RefreshCw, Store } from 'lucide-react';
import { api, type MarketRow } from '../lib/api';
import { formatNumber } from '../lib/format';
import { EmptyState, ErrorBanner, PageHeader, Spinner } from '../components/ui';

export function MarketsPage() {
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.markets();
      setMarkets(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pasar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="stack">
      <PageHeader
        title="Pasar"
        subtitle="Direktori pasar aktif beserta jumlah toko terdaftar."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <Spinner label="Memuat pasar…" />
      ) : markets.length === 0 ? (
        <EmptyState icon={<Building2 size={26} />} title="Belum ada pasar aktif" />
      ) : (
        <section className="market-grid">
          {markets.map((market) => (
            <article key={market.market_id} className="market-card">
              <div className="market-card-head">
                <span className="market-icon"><Building2 size={22} /></span>
                <span className="badge badge-green">AKTIF</span>
              </div>
              <h2>{market.name}</h2>
              <p className="market-address">
                <MapPin size={15} />
                {[market.address, market.city, market.province].filter(Boolean).join(', ') ||
                  'Alamat belum diisi'}
              </p>
              <div className="market-card-foot">
                <span>
                  <Store size={16} />
                  {formatNumber(market.store_count)} toko
                </span>
                <code>/{market.slug}</code>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
