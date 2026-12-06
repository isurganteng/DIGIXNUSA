import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Search, Users } from 'lucide-react';
import { ApiError, api, type AdminUserRow, type Paginated } from '../lib/api';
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

const ROLES = ['ADMIN', 'MERCHANT', 'VISITOR', 'OPERATOR'];
const STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

interface UserForm {
  fullName: string;
  email: string;
  password: string;
  role: string;
}

const EMPTY_FORM: UserForm = { fullName: '', email: '', password: '', role: 'MERCHANT' };

export function UsersPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<AdminUserRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setResult(
        await api.users(token, {
          q: debouncedSearch || undefined,
          role: role || undefined,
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
      setError(err instanceof Error ? err.message : 'Gagal memuat pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, debouncedSearch, role, status, page]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, role, status]);

  const changeStatus = async (user: AdminUserRow, nextStatus: string) => {
    if (!token || nextStatus === user.status) return;
    setSavingId(user.user_id);
    try {
      await api.updateUserStatus(token, user.user_id, nextStatus);
      toast.success(`Status ${user.email} diubah menjadi ${nextStatus}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status pengguna.');
    } finally {
      setSavingId(null);
    }
  };

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setCreating(true);
    setFormError(null);
    try {
      await api.createUser(token, {
        email: form.email.trim(),
        password: form.password,
        fullName: form.fullName.trim() || undefined,
        role: form.role,
      });
      setModalOpen(false);
      setForm(EMPTY_FORM);
      toast.success('Pengguna berhasil dibuat.');
      setPage(1);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat pengguna.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Pengguna"
        subtitle="Kelola akun admin, merchant, visitor, dan operator."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'spin' : undefined} />
              Muat ulang
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
              <Plus size={16} />
              Tambah pengguna
            </button>
          </>
        }
      />

      <section className="card">
        <div className="toolbar">
          <div className="input-with-icon toolbar-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari email atau nama…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter role">
            <option value="">Semua role</option>
            {ROLES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <select
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter status"
          >
            <option value="">Semua status</option>
            {STATUSES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${result.meta.total} pengguna` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat pengguna…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState icon={<Users size={26} />} title="Tidak ada pengguna" />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pengguna</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th className="hide-sm">Email terverifikasi</th>
                    <th className="hide-sm">Dibuat</th>
                    <th className="align-right">Ubah status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((user) => (
                    <tr key={user.user_id}>
                      <td>
                        <div className="cell-main">
                          <span className="avatar small">{initials(user.full_name, user.email)}</span>
                          <div>
                            <strong>{user.full_name ?? '(tanpa nama)'}</strong>
                            <span className="muted">{user.email}</span>
                          </div>
                        </div>
                      </td>
                      <td><Badge value={user.role} tone="teal" /></td>
                      <td><Badge value={user.status} /></td>
                      <td className="muted hide-sm">{formatDate(user.email_verified_at)}</td>
                      <td className="muted hide-sm">{formatDate(user.created_at)}</td>
                      <td className="align-right">
                        <select
                          className="select select-sm"
                          value={user.status}
                          disabled={savingId === user.user_id}
                          onChange={(event) => void changeStatus(user, event.target.value)}
                        >
                          {STATUSES.map((option) => (
                            <option key={option} value={option}>{option}</option>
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

      <Modal
        open={modalOpen}
        title="Tambah pengguna"
        description="Akun baru langsung aktif dan dapat login."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="create-user-form" className="btn btn-primary" disabled={creating}>
              {creating ? 'Menyimpan…' : 'Simpan pengguna'}
            </button>
          </>
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}
        <form id="create-user-form" className="form-grid" onSubmit={submitCreate}>
          <label className="field">
            <span>Nama lengkap</span>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Nama pengguna"
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="nama@digixnusa.id"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Minimal 8 karakter"
            />
          </label>
          <label className="field">
            <span>Role</span>
            <select
              className="select"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {ROLES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
        </form>
      </Modal>
    </div>
  );
}
