import { useEffect, useState, type FormEvent } from 'react';
import { Check, MessageSquareText, RefreshCw, Search, Star, X } from 'lucide-react';
import {
  ApiError,
  api,
  type Paginated,
  type ReviewRow,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, initials } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function ReviewsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<ReviewRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [target, setTarget] = useState<ReviewRow | null>(null);
  const [notes, setNotes] = useState('');
  const [working, setWorking] = useState(false);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setResult(
        await api.reviews(token, {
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
      setError(err instanceof Error ? err.message : 'Gagal memuat ulasan.');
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

  const moderate = async (review: ReviewRow, nextStatus: string, withNotes?: string) => {
    if (!token) return;
    setWorking(true);
    try {
      await api.moderateReview(token, review.review_id, {
        status: nextStatus,
        notes: withNotes || undefined,
      });
      toast.success(
        nextStatus === 'APPROVED' ? 'Ulasan disetujui dan dipublikasikan.' : 'Ulasan ditolak.',
      );
      setTarget(null);
      setNotes('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memoderasi ulasan.');
    } finally {
      setWorking(false);
    }
  };

  const submitReject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;
    await moderate(target, 'REJECTED', notes);
  };

  return (
    <div className="stack">
      <PageHeader
        title="Ulasan"
        subtitle="Setujui atau tolak ulasan pembeli terverifikasi."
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
              placeholder="Cari isi ulasan, pembeli, toko…"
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
            {result ? `${result.meta.total} ulasan` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat ulasan…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<MessageSquareText size={28} />}
            title="Tidak ada ulasan"
            description="Ulasan baru akan muncul di sini untuk dimoderasi."
          />
        ) : result ? (
          <>
            <div className="review-grid">
              {result.data.map((review) => (
                <article key={review.review_id} className="review-card">
                  <div className="review-head">
                    <span className="avatar small">{initials(review.full_name, review.email)}</span>
                    <div>
                      <strong>{review.full_name ?? review.email}</strong>
                      <span className="muted">{review.email}</span>
                    </div>
                    <Badge value={review.moderation_status} />
                  </div>

                  <div className="stars" aria-label={`Rating ${review.rating} dari 5`}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        size={15}
                        fill={value <= review.rating ? 'currentColor' : 'none'}
                        className={value <= review.rating ? 'on' : 'off'}
                      />
                    ))}
                    <span>{review.rating}/5</span>
                  </div>

                  <p className="review-text">
                    {review.review_text ?? 'Tanpa teks ulasan.'}
                  </p>

                  <div className="review-target">
                    <span className="tiny-label">Target</span>
                    <strong>{review.product_name ?? review.store_name}</strong>
                    {review.product_name && review.store_name ? (
                      <span className="muted"> · {review.store_name}</span>
                    ) : null}
                  </div>

                  <div className="review-meta">
                    <span>
                      Verifikasi: <Badge value={review.verification_status} />
                    </span>
                    <span className="muted">{formatDate(review.created_at)}</span>
                  </div>

                  {review.moderation_notes ? (
                    <p className="review-notes">Catatan: {review.moderation_notes}</p>
                  ) : null}

                  <div className="review-actions">
                    {review.moderation_status !== 'APPROVED' ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={working}
                        onClick={() => void moderate(review, 'APPROVED')}
                      >
                        <Check size={15} /> Setujui
                      </button>
                    ) : null}
                    {review.moderation_status !== 'REJECTED' ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={working}
                        onClick={() => {
                          setTarget(review);
                          setNotes('');
                        }}
                      >
                        <X size={15} /> Tolak
                      </button>
                    ) : null}
                    {review.published_at ? (
                      <span className="muted published-note">
                        Tayang {formatDate(review.published_at)}
                      </span>
                    ) : null}
                  </div>
                </article>
              ))}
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

      <Modal
        open={target !== null}
        title="Tolak ulasan"
        description="Ulasan yang ditolak tidak akan tampil di katalog publik."
        onClose={() => setTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setTarget(null)}>
              Batal
            </button>
            <button type="submit" form="reject-review-form" className="btn btn-primary" disabled={working}>
              {working ? 'Menyimpan…' : 'Tolak ulasan'}
            </button>
          </>
        }
      >
        <form id="reject-review-form" className="form-grid" onSubmit={submitReject}>
          <label className="field">
            <span>Catatan moderasi (opsional)</span>
            <textarea
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Alasan penolakan untuk catatan internal"
            />
          </label>
        </form>
      </Modal>
    </div>
  );
}
