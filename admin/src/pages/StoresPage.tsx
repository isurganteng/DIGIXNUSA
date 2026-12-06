import { useEffect, useState } from 'react';
import { RefreshCw, Search, Store } from 'lucide-react';
import { ApiError, api, type AdminStore, type Paginated } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, formatNumber, initials } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

const STATUS_OPTIONS = ['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function StoresPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<AdminStore> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setResult(
        await api.stores(token, {
          q: debouncedSearch || undefined,
          status: status || undefined,
          page,
          limit: 10,
        }),
      );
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
  }, [token, debouncedSearch, status, page]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const changeStatus = async (store: AdminStore, nextStatus: string) => {
    if (!token || nextStatus === store.status) return;
    setSavingId(store.store_id);
    try {
      await api.updateStoreStatus(token, store.store_id, nextStatus);
      toast.success(`Status "${store.store_name}" diubah menjadi ${nextStatus}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status toko.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Toko"
        subtitle="Kelola publikasi dan status seluruh toko katalog."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      <section className="card">
        <div className="toolbar">
          <div className="input-with-icon toolbar-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari nama toko…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            className="select"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter status"
          >
            <option value="">Semua status</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${formatNumber(result.meta.total)} toko` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat toko…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<Store size={26} />}
            title="Tidak ada toko"
            description="Coba ubah kata kunci atau filter status."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Toko</th>
                    <th className="hide-sm">Pasar</th>
                    <th>Produk</th>
                    <th className="hide-sm">Langganan</th>
                    <th>Status</th>
                    <th className="hide-sm">Dibuat</th>
                    <th className="align-right">Ubah status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((store) => (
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
                      <td className="hide-sm">
                        {store.subscription_status ? (
                          <Badge value={store.subscription_status} />
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td><Badge value={store.status} /></td>
                      <td className="muted hide-sm">{formatDate(store.created_at)}</td>
                      <td className="align-right">
                        <select
                          className="select select-sm"
                          value={store.status}
                          disabled={savingId === store.store_id}
                          onChange={(event) => void changeStatus(store, event.target.value)}
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={result.meta.page}
              limit={result.meta.limit}
              total={result.meta.total}
              onChange={setPage}
            />
          </>
        ) : null}
      </section>
    </div>
  );
}
