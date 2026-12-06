import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BadgeCheck, Package, Plus, RefreshCw, Store } from 'lucide-react';
import {
  ApiError,
  api,
  type MerchantProductRow,
  type MerchantStoreRow,
} from '../../lib/api';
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

export function MerchantOverviewPage() {
  const { token, user, logout } = useAuth();
  const toast = useToast();
  const [stores, setStores] = useState<MerchantStoreRow[] | null>(null);
  const [recent, setRecent] = useState<MerchantProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [storeResponse, productResponse] = await Promise.all([
        api.merchantStores(token),
        api.merchantProducts(token, { limit: 5 }),
      ]);
      setStores(storeResponse.data);
      setRecent(productResponse.data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const refresh = () => {
    void load().then(() => toast.success('Ringkasan diperbarui.'));
  };

  const storeList = stores ?? [];
  const totalProducts = storeList.reduce((sum, store) => sum + Number(store.product_count), 0);
  const activeStores = storeList.filter((store) => store.status === 'ACTIVE').length;

  return (
    <div className="stack">
      <PageHeader
        title={`Halo, ${user?.fullName?.split(' ')[0] ?? 'Merchant'}`}
        subtitle="Ringkasan toko dan produk yang Anda kelola."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={refresh} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'spin' : undefined} />
              Muat ulang
            </button>
            <Link to="/merchant/products" className="btn btn-primary">
              <Plus size={16} />
              Produk baru
            </Link>
          </>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {loading && !stores ? (
        <Spinner label="Memuat ringkasan…" />
      ) : (
        <>
          <section className="mini-stat-grid">
            <div className="mini-stat">
              <span>Toko dikelola</span>
              <strong>{formatNumber(storeList.length)}</strong>
            </div>
            <div className="mini-stat">
              <span>Toko aktif</span>
              <strong className="text-green">{formatNumber(activeStores)}</strong>
            </div>
            <div className="mini-stat">
              <span>Total produk</span>
              <strong>{formatNumber(totalProducts)}</strong>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Toko saya</h2>
              <Link to="/merchant/stores" className="link-inline">
                Kelola toko <ArrowUpRight size={14} />
              </Link>
            </div>

            {storeList.length === 0 ? (
              <EmptyState
                icon={<Store size={26} />}
                title="Belum ada toko"
                description="Hubungi admin untuk menghubungkan akun Anda dengan toko."
              />
            ) : (
              <div className="merchant-store-grid">
                {storeList.map((store) => (
                  <Link
                    key={store.store_id}
                    to={`/merchant/stores/${store.store_id}`}
                    className="merchant-store-card"
                  >
                    <div className="cell-main">
                      <span className="table-avatar">{initials(store.store_name, store.slug)}</span>
                      <div>
                        <strong>{store.store_name}</strong>
                        <span className="muted">
                          {store.market_name}
                          {store.unit_code ? ` · ${store.unit_code}` : ''}
                        </span>
                      </div>
                      <Badge value={store.status} />
                    </div>
                    <div className="merchant-store-foot">
                      <span>
                        <Package size={14} /> {formatNumber(store.product_count)} produk
                      </span>
                      <span>
                        <BadgeCheck size={14} /> {formatNumber(store.merchant_count)} merchant
                      </span>
                      <ArrowUpRight size={16} className="muted" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Produk terbaru</h2>
              <Link to="/merchant/products" className="link-inline">
                Semua produk <ArrowUpRight size={14} />
              </Link>
            </div>

            {recent.length === 0 ? (
              <EmptyState
                icon={<Package size={26} />}
                title="Belum ada produk"
                description="Tambahkan produk pertama Anda untuk tampil di katalog."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Produk</th>
                      <th>Toko</th>
                      <th>Harga retail</th>
                      <th>Status</th>
                      <th>Diperbarui</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((product) => (
                      <tr key={product.product_id}>
                        <td>
                          <Link to={`/merchant/products/${product.product_id}`} className="cell-main">
                            <span className="table-avatar">
                              {initials(product.product_name, product.product_id)}
                            </span>
                            <div>
                              <strong>{product.product_name}</strong>
                              <span className="muted">{product.sku ?? 'Tanpa SKU'}</span>
                            </div>
                          </Link>
                        </td>
                        <td>{product.store_name}</td>
                        <td>
                          {product.retail_price
                            ? `Rp ${formatNumber(product.retail_price)}`
                            : '—'}
                        </td>
                        <td>
                          <Badge value={product.status} />
                        </td>
                        <td className="muted">{formatDate(product.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
