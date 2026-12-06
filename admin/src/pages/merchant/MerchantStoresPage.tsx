import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Package, RefreshCw, Store } from 'lucide-react';
import { ApiError, api, type MerchantStoreRow } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatNumber, initials } from '../../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui';

export function MerchantStoresPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [stores, setStores] = useState<MerchantStoreRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.merchantStores(token);
      setStores(response.data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat toko.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="stack">
      <PageHeader
        title="Toko saya"
        subtitle="Toko tempat Anda terdaftar sebagai merchant aktif."
        actions={
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void load().then(() => toast.success('Daftar toko diperbarui.'))}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {loading && !stores ? (
        <Spinner label="Memuat toko…" />
      ) : !stores || stores.length === 0 ? (
        <EmptyState
          icon={<Store size={26} />}
          title="Belum ada toko"
          description="Minta admin menghubungkan akun Anda dengan toko di pasar."
        />
      ) : (
        <section className="merchant-store-grid">
          {stores.map((store) => (
            <article key={store.store_id} className="merchant-store-card static">
              <div className="cell-main">
                <span className="table-avatar">{initials(store.store_name, store.slug)}</span>
                <div>
                  <strong>{store.store_name}</strong>
                  <span className="muted">/{store.slug}</span>
                </div>
                <Badge value={store.status} />
              </div>

              <dl className="merchant-facts">
                <div>
                  <dt>Pasar</dt>
                  <dd>{store.market_name}</dd>
                </div>
                <div>
                  <dt>Unit</dt>
                  <dd>{store.unit_code ?? '—'}</dd>
                </div>
                <div>
                  <dt>Produk</dt>
                  <dd>
                    <Package size={13} /> {formatNumber(store.product_count)}
                  </dd>
                </div>
                <div>
                  <dt>Bergabung</dt>
                  <dd>{formatDate(store.published_at)}</dd>
                </div>
              </dl>

              <div className="merchant-store-actions">
                <Link to={`/merchant/products?storeId=${store.store_id}`} className="btn btn-ghost btn-sm">
                  <Package size={15} /> Produk
                </Link>
                <Link to={`/merchant/stores/${store.store_id}`} className="btn btn-primary btn-sm">
                  Kelola toko <ArrowUpRight size={15} />
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
