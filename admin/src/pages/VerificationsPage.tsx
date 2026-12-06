import { useEffect, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  ExternalLink,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  ApiError,
  api,
  type Paginated,
  type VerificationRow,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, formatDateTime, initials } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

const STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'];

const METHOD_LABELS: Record<string, string> = {
  API: 'API kanal',
  OPERATOR_CONFIRMATION: 'Konfirmasi operator',
  MANUAL_ADMIN: 'Pemeriksaan admin',
};

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function VerificationsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<VerificationRow> | null>(null);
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
        await api.verifications(token, {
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
      setError(err instanceof Error ? err.message : 'Gagal memuat verifikasi.');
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

  const act = async (verification: VerificationRow, nextStatus: 'VERIFIED' | 'REJECTED') => {
    if (!token) return;
    const label = nextStatus === 'VERIFIED' ? 'memverifikasi' : 'menolak';
    if (!window.confirm(`Yakin ${label} bukti pembelian ini?`)) return;

    setWorkingId(verification.verification_id);
    try {
      await api.updateVerification(token, verification.verification_id, nextStatus);
      toast.success(
        nextStatus === 'VERIFIED'
          ? 'Pembelian diverifikasi. Pembeli dapat menulis ulasan.'
          : 'Verifikasi pembelian ditolak.',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui verifikasi.');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Verifikasi pembelian"
        subtitle="Periksa bukti transaksi sebelum pembeli diizinkan menulis ulasan."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      <div className="info-banner">
        <ClipboardCheck size={20} />
        <div>
          <strong>Hanya pembelian VERIFIED yang dapat menjadi dasar ulasan</strong>
          <p>
            Klik kanal atau buka referensi bukti untuk memastikan transaksi benar-benar
            terjadi di toko/ marketplace terkait.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="input-with-icon toolbar-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari no. pesanan, pembeli, toko…"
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
            {result ? `${result.meta.total} verifikasi` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat verifikasi…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck size={28} />}
            title="Tidak ada verifikasi"
            description="Bukti pembelian baru akan muncul di sini."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pembeli</th>
                    <th>Toko / Produk</th>
                    <th>Kanal</th>
                    <th>Metode</th>
                    <th>Bukti</th>
                    <th>Diajukan</th>
                    <th>Status</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((verification) => (
                    <tr key={verification.verification_id}>
                      <td>
                        <div className="cell-main">
                          <span className="avatar small">
                            {initials(verification.full_name, verification.email)}
                          </span>
                          <div>
                            <strong>{verification.full_name ?? verification.email}</strong>
                            <span className="muted">{verification.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {verification.store_name}
                        <span className="muted block">
                          {verification.product_name ?? 'Level toko'}
                        </span>
                      </td>
                      <td>
                        {verification.channel_name}
                        <span className="muted block">{verification.channel_type}</span>
                      </td>
                      <td>{METHOD_LABELS[verification.verification_method] ?? verification.verification_method}</td>
                      <td>
                        {verification.external_order_ref ? (
                          <code className="proof-ref">{verification.external_order_ref}</code>
                        ) : (
                          <span className="muted">—</span>
                        )}
                        {verification.proof_reference ? (
                          verification.proof_reference.startsWith('http') ? (
                            <a
                              href={verification.proof_reference}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="proof-link"
                            >
                              Lihat bukti <ExternalLink size={12} />
                            </a>
                          ) : (
                            <span className="muted block proof-path">
                              {verification.proof_reference}
                            </span>
                          )
                        ) : null}
                      </td>
                      <td className="muted">{formatDate(verification.created_at)}</td>
                      <td>
                        <Badge value={verification.verification_status} />
                        {verification.verified_at ? (
                          <span className="muted block verified-at">
                            {formatDateTime(verification.verified_at)}
                          </span>
                        ) : null}
                      </td>
                      <td className="align-right">
                        <div className="row-actions">
                          {verification.verification_status !== 'VERIFIED' ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={workingId === verification.verification_id}
                              onClick={() => void act(verification, 'VERIFIED')}
                            >
                              <Check size={14} /> Verifikasi
                            </button>
                          ) : null}
                          {verification.verification_status !== 'REJECTED' ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={workingId === verification.verification_id}
                              onClick={() => void act(verification, 'REJECTED')}
                            >
                              <X size={14} /> Tolak
                            </button>
                          ) : null}
                        </div>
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
