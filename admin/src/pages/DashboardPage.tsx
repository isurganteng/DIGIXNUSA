import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  ClipboardCheck,
  CreditCard,
  Handshake,
  Package,
  RefreshCw,
  Star,
  Store,
  Users,
  Wifi,
} from 'lucide-react';
import { ApiError, api, type AdminStats } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatCurrency, formatDate, formatNumber, initials } from '../lib/format';
import { Badge, EmptyState, ErrorBanner, PageHeader, Spinner, useToast } from '../components/ui';

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: string;
}) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <span className="stat-icon">{icon}</span>
      <div>
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        <span className="stat-hint">{hint}</span>
      </div>
    </article>
  );
}

export function DashboardPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setStats(await api.stats(token));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat statistik.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const refresh = () => {
    void load().then(() => toast.success('Statistik diperbarui.'));
  };

  return (
    <div className="stack">
      <PageHeader
        title="Dashboard"
        subtitle="Ringkasan operasional platform katalog DIGIXNUSA."
        actions={
          <button type="button" className="btn btn-ghost" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {loading && !stats ? (
        <Spinner label="Memuat statistik…" />
      ) : stats ? (
        <>
          <section className="stat-grid">
            <StatCard
              icon={<Users size={22} />}
              label="Total pengguna"
              value={formatNumber(stats.users.total)}
              hint={`${formatNumber(stats.users.admins)} admin · ${formatNumber(stats.users.merchants)} merchant · ${formatNumber(stats.users.visitors)} visitor`}
              tone="teal"
            />
            <StatCard
              icon={<Store size={22} />}
              label="Total toko"
              value={formatNumber(stats.stores.total)}
              hint={`${formatNumber(stats.stores.active)} aktif · ${formatNumber(stats.stores.draft)} draft · ${formatNumber(stats.stores.suspended)} suspend`}
              tone="indigo"
            />
            <StatCard
              icon={<Package size={22} />}
              label="Total produk"
              value={formatNumber(stats.products.total)}
              hint={`${formatNumber(stats.products.active)} produk aktif`}
              tone="amber"
            />
            <StatCard
              icon={<Building2 size={22} />}
              label="Pasar"
              value={formatNumber(stats.markets.total)}
              hint={`${formatNumber(stats.markets.active)} pasar aktif`}
              tone="sky"
            />
          </section>

          <section className="dashboard-grid">
            <div className="card">
              <div className="card-head">
                <h2>Distribusi status toko</h2>
                <Link to="/stores" className="link-inline">
                  Kelola <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="status-bars">
                {[
                  { label: 'Aktif', value: stats.stores.active, tone: 'green' },
                  { label: 'Draft', value: stats.stores.draft, tone: 'amber' },
                  { label: 'Suspend', value: stats.stores.suspended, tone: 'red' },
                  {
                    label: 'Lainnya',
                    value: Math.max(
                      0,
                      stats.stores.total -
                        stats.stores.active -
                        stats.stores.draft -
                        stats.stores.suspended,
                    ),
                    tone: 'slate',
                  },
                ].map((item) => {
                  const percent =
                    stats.stores.total === 0 ? 0 : Math.round((item.value / stats.stores.total) * 100);
                  return (
                    <div key={item.label} className="status-bar-row">
                      <div className="status-bar-label">
                        <span>{item.label}</span>
                        <strong>{formatNumber(item.value)}</strong>
                      </div>
                      <div className="status-bar-track">
                        <div
                          className={`status-bar-fill tone-${item.tone}`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className="status-bar-percent">{percent}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>Perlu perhatian</h2>
              </div>
              <ul className="attention-list">
                <li>
                  <span className="attention-icon amber"><Handshake size={18} /></span>
                  <div>
                    <strong>{formatNumber(stats.merchants.pending)} merchant menunggu verifikasi</strong>
                    <span>{formatNumber(stats.merchants.verified)} sudah terverifikasi</span>
                  </div>
                  <Link to="/merchants" className="btn btn-ghost btn-sm">Lihat</Link>
                </li>
                <li>
                  <span className="attention-icon indigo"><Star size={18} /></span>
                  <div>
                    <strong>{formatNumber(stats.reviews.pending)} ulasan menunggu moderasi</strong>
                    <span>{formatNumber(stats.reviews.approved)} ulasan sudah tayang</span>
                  </div>
                  <Link to="/reviews" className="btn btn-ghost btn-sm">Moderasi</Link>
                </li>
                <li>
                  <span className="attention-icon amber"><ClipboardCheck size={18} /></span>
                  <div>
                    <strong>{formatNumber(stats.verifications.pending)} verifikasi pembelian pending</strong>
                    <span>{formatNumber(stats.verifications.verified)} sudah terverifikasi</span>
                  </div>
                  <Link to="/verifications" className="btn btn-ghost btn-sm">Periksa</Link>
                </li>
                <li>
                  <span className="attention-icon teal"><CreditCard size={18} /></span>
                  <div>
                    <strong>{formatNumber(stats.subscriptions.catalogActive)} langganan katalog aktif</strong>
                    <span>
                      Tagihan terbuka {formatCurrency(stats.billing.catalogOutstanding)}
                    </span>
                  </div>
                  <Link to="/subscriptions" className="btn btn-ghost btn-sm">Kelola</Link>
                </li>
                <li>
                  <span className="attention-icon sky"><Wifi size={18} /></span>
                  <div>
                    <strong>{formatNumber(stats.subscriptions.internetActive)} langganan internet aktif</strong>
                    <span>
                      Tagihan terbuka {formatCurrency(stats.billing.internetOutstanding)}
                    </span>
                  </div>
                  <Link to="/invoices" className="btn btn-ghost btn-sm">Invoice</Link>
                </li>
              </ul>
            </div>
          </section>

          <section className="dashboard-grid wide-left">
            <div className="card">
              <div className="card-head">
                <h2>Toko terbaru</h2>
                <Link to="/stores" className="link-inline">
                  Semua toko <ArrowUpRight size={14} />
                </Link>
              </div>
              {stats.recentStores.length === 0 ? (
                <EmptyState title="Belum ada toko" description="Toko baru akan muncul di sini." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Toko</th>
                        <th className="hide-sm">Pasar / Unit</th>
                        <th>Produk</th>
                        <th>Status</th>
                        <th className="hide-sm">Dibuat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentStores.map((store) => (
                        <tr key={store.store_id}>
                          <td>
                            <div className="cell-main">
                              <span className="table-avatar">{initials(store.store_name, store.slug)}</span>
                              <div>
                                <strong>{store.store_name}</strong>
                                <span className="muted">/{store.slug}</span>
                              </div>
                            </div>
                          </td>
                          <td className="hide-sm">
                            {store.market_name}
                            <span className="muted block">{store.unit_code ?? 'Tanpa unit'}</span>
                          </td>
                          <td>{formatNumber(store.product_count)}</td>
                          <td><Badge value={store.status} /></td>
                          <td className="muted hide-sm">{formatDate(store.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h2>Pengguna terbaru</h2>
                <Link to="/users" className="link-inline">
                  Semua <ArrowUpRight size={14} />
                </Link>
              </div>
              <ul className="user-list">
                {stats.recentUsers.map((user) => (
                  <li key={user.user_id}>
                    <span className="avatar small">{initials(user.full_name, user.email)}</span>
                    <div>
                      <strong>{user.full_name ?? user.email}</strong>
                      <span className="muted">{user.email}</span>
                    </div>
                    <Badge value={user.role} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
