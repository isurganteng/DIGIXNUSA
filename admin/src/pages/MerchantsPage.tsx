import { useEffect, useState, type FormEvent } from 'react';
import { Handshake, Plus, RefreshCw } from 'lucide-react';
import { ApiError, api, type AdminUserRow, type MerchantRow } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatNumber, initials } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Spinner,
  useToast,
} from '../components/ui';

interface MerchantForm {
  userId: string;
  merchantName: string;
  phoneNumber: string;
  identityStatus: string;
}

const EMPTY_FORM: MerchantForm = {
  userId: '',
  merchantName: '',
  phoneNumber: '',
  identityStatus: 'PENDING',
};

export function MerchantsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [merchants, setMerchants] = useState<MerchantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<MerchantForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [userOptions, setUserOptions] = useState<AdminUserRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.merchants(token);
      setMerchants(response.data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat merchant.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const openModal = async () => {
    setModalOpen(true);
    setFormError(null);
    if (!token || userOptions.length > 0) return;
    setLoadingUsers(true);
    try {
      const response = await api.users(token, { limit: 100 });
      setUserOptions(response.data.filter((user) => user.role !== 'ADMIN'));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoadingUsers(false);
    }
  };

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setCreating(true);
    setFormError(null);
    try {
      await api.createMerchant(token, {
        userId: form.userId,
        merchantName: form.merchantName.trim(),
        phoneNumber: form.phoneNumber.trim() || undefined,
        identityStatus: form.identityStatus,
      });
      setModalOpen(false);
      setForm(EMPTY_FORM);
      toast.success('Profil merchant berhasil dibuat.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat merchant.');
    } finally {
      setCreating(false);
    }
  };

  const verified = merchants.filter((item) => item.identity_status === 'VERIFIED').length;
  const pending = merchants.filter((item) => item.identity_status === 'PENDING').length;

  return (
    <div className="stack">
      <PageHeader
        title="Merchant"
        subtitle="Profil usaha yang terhubung ke akun pengguna dan toko."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'spin' : undefined} />
              Muat ulang
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void openModal()}>
              <Plus size={16} />
              Tambah merchant
            </button>
          </>
        }
      />

      <section className="mini-stat-grid">
        <div className="mini-stat">
          <span>Total merchant</span>
          <strong>{formatNumber(merchants.length)}</strong>
        </div>
        <div className="mini-stat">
          <span>Terverifikasi</span>
          <strong className="text-green">{formatNumber(verified)}</strong>
        </div>
        <div className="mini-stat">
          <span>Menunggu verifikasi</span>
          <strong className="text-amber">{formatNumber(pending)}</strong>
        </div>
      </section>

      <section className="card">
        {error ? <ErrorBanner message={error} /> : null}

        {loading ? (
          <Spinner label="Memuat merchant…" />
        ) : merchants.length === 0 ? (
          <EmptyState
            icon={<Handshake size={26} />}
            title="Belum ada merchant"
            description="Tambahkan profil merchant untuk akun pengguna."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th>Akun</th>
                  <th className="hide-sm">Telepon</th>
                  <th>Toko</th>
                  <th>Identitas</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {merchants.map((merchant) => (
                  <tr key={merchant.merchant_id}>
                    <td>
                      <div className="cell-main">
                        <span className="table-avatar">
                          {initials(merchant.merchant_name, merchant.email)}
                        </span>
                        <div>
                          <strong>{merchant.merchant_name}</strong>
                          <span className="muted">{merchant.phone_number ?? 'Tanpa telepon'}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      {merchant.full_name ?? merchant.email}
                      <span className="muted block">{merchant.email}</span>
                    </td>
                    <td className="hide-sm">{merchant.phone_number ?? '—'}</td>
                    <td>{formatNumber(merchant.store_count)}</td>
                    <td><Badge value={merchant.identity_status} /></td>
                    <td><Badge value={merchant.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        title="Tambah merchant"
        description="Hubungkan profil merchant ke akun pengguna yang sudah ada."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="create-merchant-form" className="btn btn-primary" disabled={creating}>
              {creating ? 'Menyimpan…' : 'Simpan merchant'}
            </button>
          </>
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}
        <form id="create-merchant-form" className="form-grid" onSubmit={submitCreate}>
          <label className="field">
            <span>Akun pengguna</span>
            <select
              className="select"
              required
              value={form.userId}
              onChange={(e) => setForm({ ...form, userId: e.target.value })}
              disabled={loadingUsers}
            >
              <option value="">
                {loadingUsers ? 'Memuat pengguna…' : 'Pilih pengguna'}
              </option>
              {userOptions.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.email} · {user.role}
                </option>
              ))}
            </select>
            <small className="field-hint">
              Pengguna harus memiliki role MERCHANT atau akan dipakai sebagai akun merchant.
            </small>
          </label>
          <label className="field">
            <span>Nama merchant / usaha</span>
            <input
              type="text"
              required
              minLength={2}
              value={form.merchantName}
              onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
              placeholder="Contoh: Dapur Bu Sari"
            />
          </label>
          <label className="field">
            <span>Nomor telepon (E.164)</span>
            <input
              type="tel"
              value={form.phoneNumber}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              placeholder="+6281234567890"
              pattern="^\+[1-9][0-9]{7,14}$"
            />
          </label>
          <label className="field">
            <span>Status identitas</span>
            <select
              className="select"
              value={form.identityStatus}
              onChange={(e) => setForm({ ...form, identityStatus: e.target.value })}
            >
              <option value="PENDING">PENDING</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </label>
        </form>
      </Modal>
    </div>
  );
}
