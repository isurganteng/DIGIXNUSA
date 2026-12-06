import { useEffect, useState } from 'react';
import { BellRing, RefreshCw, RotateCcw, Search } from 'lucide-react';
import {
  ApiError,
  api,
  type NotificationRow,
  type Paginated,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDateTime, formatNumber } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

const STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'CANCELLED'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function NotificationsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<NotificationRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setResult(
        await api.notifications(token, {
          q: debouncedSearch || undefined,
          status: status || undefined,
          page,
          limit: 12,
        }),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat notifikasi.');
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

  const retry = async (notification: NotificationRow) => {
    if (!token) return;
    setWorkingId(notification.notification_id);
    try {
      await api.retryNotification(token, notification.notification_id);
      toast.success('Notifikasi dimasukkan kembali ke antrean.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengantrekan ulang.');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Notifikasi"
        subtitle="Antrean email/WhatsApp yang dikirim worker secara asynchronous."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      <div className="info-banner">
        <BellRing size={20} />
        <div>
          <strong>Worker berjalan terpisah dari API</strong>
          <p>
            Tanpa kredensial provider, worker mencatat pesan ke log dan menandainya
            SENT. Isi <code>RESEND_API_KEY</code> / <code>WHATSAPP_API_URL</code> untuk
            pengiriman nyata.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="input-with-icon toolbar-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari penerima, template, subjek…"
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
            {STATUSES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${formatNumber(result.meta.total)} notifikasi` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat notifikasi…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<BellRing size={26} />}
            title="Belum ada notifikasi"
            description="Email/WhatsApp dari aktivitas pengunjung akan tampil di sini."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Penerima</th>
                    <th>Kanal</th>
                    <th>Template</th>
                    <th>Status</th>
                    <th>Percobaan</th>
                    <th>Jadwal</th>
                    <th>Terkirim</th>
                    <th>Error</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((notification) => (
                    <tr key={notification.notification_id}>
                      <td>
                        <strong>{notification.recipient}</strong>
                        {notification.subject ? (
                          <span className="muted block">{notification.subject}</span>
                        ) : null}
                      </td>
                      <td><Badge value={notification.channel} tone="teal" /></td>
                      <td>{notification.template}</td>
                      <td><Badge value={notification.status} /></td>
                      <td>{notification.attempts}</td>
                      <td className="muted">{formatDateTime(notification.scheduled_at)}</td>
                      <td className="muted">{formatDateTime(notification.sent_at)}</td>
                      <td>
                        {notification.last_error ? (
                          <span className="notification-error" title={notification.last_error}>
                            {notification.last_error}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="align-right">
                        {notification.status === 'FAILED' ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={workingId === notification.notification_id}
                            onClick={() => void retry(notification)}
                          >
                            <RotateCcw size={14} /> Kirim ulang
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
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
