import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Globe2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Save,
  Upload,
} from 'lucide-react';
import {
  ApiError,
  api,
  type ChannelRow,
  type MerchantProductRow,
  type MerchantStoreDetail,
  type OperatorRow,
  type StoreChannel,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatNumber, initials } from '../../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui';

const STORE_STATUSES = ['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'];

interface StoreForm {
  storeName: string;
  description: string;
  logoUrl: string;
  status: string;
}

interface ChannelForm {
  channelId: string;
  routeType: string;
  operatorId: string;
  botFlowCode: string;
  destinationNumber: string;
  externalUrl: string;
  priority: string;
}

const EMPTY_CHANNEL: ChannelForm = {
  channelId: '',
  routeType: '',
  operatorId: '',
  botFlowCode: '',
  destinationNumber: '',
  externalUrl: '',
  priority: '0',
};

export function MerchantStoreDetailPage() {
  const { storeId } = useParams<{ storeId: string }>();
  const { token, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [store, setStore] = useState<MerchantStoreDetail | null>(null);
  const [products, setProducts] = useState<MerchantProductRow[]>([]);
  const [channels, setChannels] = useState<StoreChannel[]>([]);
  const [channelMaster, setChannelMaster] = useState<ChannelRow[]>([]);
  const [operators, setOperators] = useState<OperatorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<StoreForm>({
    storeName: '',
    description: '',
    logoUrl: '',
    status: 'DRAFT',
  });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [channelModal, setChannelModal] = useState<'create' | 'edit' | null>(null);
  const [editingChannel, setEditingChannel] = useState<StoreChannel | null>(null);
  const [channelForm, setChannelForm] = useState<ChannelForm>(EMPTY_CHANNEL);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [savingChannel, setSavingChannel] = useState(false);

  const load = async () => {
    if (!token || !storeId) return;
    setLoading(true);
    setError(null);
    try {
      const [storeResponse, productResponse, channelResponse, masterResponse, operatorResponse] =
        await Promise.all([
          api.merchantStore(token, storeId),
          api.merchantProducts(token, { storeId, limit: 50 }),
          api.storeChannels(token, storeId),
          api.channels(token),
          api.operators(token),
        ]);
      setStore(storeResponse);
      setProducts(productResponse.data);
      setChannels(channelResponse.data);
      setChannelMaster(masterResponse.data);
      setOperators(operatorResponse.data);
      setForm({
        storeName: storeResponse.store_name,
        description: storeResponse.description ?? '',
        logoUrl: storeResponse.logo_url ?? '',
        status: storeResponse.status,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setError('Toko tidak ditemukan atau bukan milik Anda.');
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
  }, [token, storeId]);

  const selectedChannel = useMemo(
    () => channelMaster.find((channel) => channel.channel_id === channelForm.channelId),
    [channelMaster, channelForm.channelId],
  );

  const isWhatsapp = selectedChannel?.channel_type === 'WHATSAPP_BOT';

  const saveStore = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !storeId) return;
    setSaving(true);
    try {
      await api.updateMerchantStore(token, storeId, {
        storeName: form.storeName.trim(),
        description: form.description.trim() || null,
        logoUrl: form.logoUrl.trim() || null,
        status: form.status,
      });
      toast.success('Profil toko disimpan.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan toko.');
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !token || !storeId) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran logo maksimal 5 MB.');
      return;
    }

    setUploadingLogo(true);
    try {
      const uploaded = await api.uploadImage(token, file);
      await api.updateMerchantStore(token, storeId, { logoUrl: uploaded.url });
      toast.success('Logo toko berhasil diunggah.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const openChannelCreate = () => {
    setEditingChannel(null);
    setChannelForm(EMPTY_CHANNEL);
    setChannelError(null);
    setChannelModal('create');
  };

  const openChannelEdit = (channel: StoreChannel) => {
    setEditingChannel(channel);
    setChannelForm({
      channelId: channel.channel_id,
      routeType: channel.route_type ?? '',
      operatorId: channel.operator_id ?? '',
      botFlowCode: channel.bot_flow_code ?? '',
      destinationNumber: channel.destination_number ?? '',
      externalUrl: channel.external_url ?? '',
      priority: String(channel.priority ?? 0),
    });
    setChannelError(null);
    setChannelModal('edit');
  };

  const submitChannel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !storeId) return;
    setSavingChannel(true);
    setChannelError(null);

    const payload: Record<string, unknown> = {
      priority: Number(channelForm.priority) || 0,
    };
    if (channelModal === 'create') payload.channelId = channelForm.channelId;
    if (isWhatsapp) {
      payload.routeType = channelForm.routeType || null;
      payload.operatorId = channelForm.operatorId || null;
      payload.botFlowCode = channelForm.botFlowCode.trim() || null;
      payload.destinationNumber = channelForm.destinationNumber.trim() || null;
      payload.externalUrl = null;
    } else {
      payload.routeType = null;
      payload.operatorId = null;
      payload.botFlowCode = null;
      payload.destinationNumber = null;
      payload.externalUrl = channelForm.externalUrl.trim() || null;
    }

    try {
      if (channelModal === 'edit' && editingChannel) {
        await api.updateChannel(token, editingChannel.store_channel_id, payload);
        toast.success('Kanal pemesanan diperbarui.');
      } else {
        await api.addChannel(token, storeId, payload);
        toast.success('Kanal pemesanan ditambahkan.');
      }
      setChannelModal(null);
      const response = await api.storeChannels(token, storeId);
      setChannels(response.data);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Gagal menyimpan kanal.');
    } finally {
      setSavingChannel(false);
    }
  };

  const toggleChannel = async (channel: StoreChannel) => {
    if (!token) return;
    try {
      await api.updateChannel(token, channel.store_channel_id, { isActive: !channel.is_active });
      setChannels((current) =>
        current.map((item) =>
          item.store_channel_id === channel.store_channel_id
            ? { ...item, is_active: !item.is_active }
            : item,
        ),
      );
      toast.success(channel.is_active ? 'Kanal dinonaktifkan.' : 'Kanal diaktifkan.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah kanal.');
    }
  };

  if (loading && !store) {
    return <Spinner label="Memuat toko…" />;
  }

  if (error || !store) {
    return (
      <div className="stack">
        <ErrorBanner message={error ?? 'Toko tidak ditemukan.'} />
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/merchant/stores')}>
          <ArrowLeft size={16} /> Kembali ke daftar toko
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      <Link to="/merchant/stores" className="link-inline">
        <ArrowLeft size={14} /> Semua toko
      </Link>

      <PageHeader
        title={store.store_name}
        subtitle={`${store.market_name}${store.unit_code ? ` · ${store.unit_code}` : ''}`}
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      <div className="merchant-detail-grid">
        <section className="card">
          <div className="card-head">
            <h2>Profil toko</h2>
            <Badge value={store.status} />
          </div>
          <form className="form-grid" onSubmit={saveStore}>
            <label className="field">
              <span>Nama toko</span>
              <input
                type="text"
                required
                minLength={2}
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Deskripsi</span>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Ceritakan produk dan keunggulan toko Anda"
              />
            </label>
            <label className="field">
              <span>URL logo</span>
              <input
                type="url"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://…"
              />
            </label>
            <div className="logo-row">
              <div className="logo-preview">
                {store.logo_url ? (
                  <img
                    src={store.logo_url}
                    alt=""
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{initials(store.store_name, store.slug)}</span>
                )}
              </div>
              <div>
                <label className="btn btn-ghost btn-sm upload-button">
                  <Upload size={15} />
                  {uploadingLogo ? 'Mengunggah…' : 'Unggah logo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadLogo}
                    disabled={uploadingLogo}
                  />
                </label>
                <p className="hint-text">JPEG/PNG/WebP maksimal 5 MB. Logo langsung disimpan.</p>
              </div>
            </div>
            <label className="field">
              <span>Status publikasi</span>
              <select
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STORE_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} /> {saving ? 'Menyimpan…' : 'Simpan perubahan'}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Kanal pemesanan</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={openChannelCreate}>
              <Plus size={15} /> Tambah
            </button>
          </div>

          {channels.length === 0 ? (
            <EmptyState
              icon={<MessageCircle size={24} />}
              title="Belum ada kanal"
              description="Tambahkan WhatsApp, Jastip, atau marketplace."
            />
          ) : (
            <ul className="channel-admin-list">
              {channels.map((channel) => (
                <li key={channel.store_channel_id} className={channel.is_active ? '' : 'is-off'}>
                  <span className={`channel-admin-icon ${channel.channel_type === 'WHATSAPP_BOT' ? 'wa' : ''}`}>
                    {channel.channel_type === 'WHATSAPP_BOT' ? (
                      <MessageCircle size={17} />
                    ) : (
                      <Globe2 size={17} />
                    )}
                  </span>
                  <div className="channel-admin-main">
                    <strong>
                      {channel.channel_name}
                      {channel.route_type ? ` · ${channel.route_type}` : ''}
                    </strong>
                    <span>
                      {channel.operator_name ??
                        channel.destination_number ??
                        channel.external_url ??
                        'Tanpa tujuan'}
                      {channel.bot_flow_code ? ` · ${channel.bot_flow_code}` : ''}
                    </span>
                  </div>
                  <Badge value={channel.is_active ? 'ACTIVE' : 'INACTIVE'} />
                  <button
                    type="button"
                    className="icon-button"
                    title="Ubah"
                    onClick={() => openChannelEdit(channel)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    title={channel.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    onClick={() => void toggleChannel(channel)}
                  >
                    <Power size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="hint-text">
            Satu toko dapat mengaktifkan WhatsApp langsung dan Jastip sekaligus.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Produk toko</h2>
          <Link to={`/merchant/products?storeId=${store.store_id}`} className="link-inline">
            Kelola produk <ArrowUpRight size={14} />
          </Link>
        </div>

        {products.length === 0 ? (
          <EmptyState
            icon={<Package size={24} />}
            title="Belum ada produk"
            description="Tambahkan produk dari halaman Produk."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>SKU</th>
                  <th>Harga retail</th>
                  <th>Status</th>
                  <th>Diperbarui</th>
                  <th className="align-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.product_id}>
                    <td>
                      <div className="cell-main">
                        <span className="table-avatar">
                          {initials(product.product_name, product.product_id)}
                        </span>
                        <strong>{product.product_name}</strong>
                      </div>
                    </td>
                    <td>{product.sku ?? '—'}</td>
                    <td>
                      {product.retail_price ? `Rp ${formatNumber(product.retail_price)}` : '—'}
                    </td>
                    <td><Badge value={product.status} /></td>
                    <td className="muted">{formatDate(product.updated_at)}</td>
                    <td className="align-right">
                      <Link
                        to={`/merchant/products/${product.product_id}`}
                        className="btn btn-ghost btn-sm"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={channelModal !== null}
        title={channelModal === 'edit' ? 'Ubah kanal pemesanan' : 'Tambah kanal pemesanan'}
        description="Katalog akan mengarahkan pembeli ke kanal yang aktif."
        onClose={() => setChannelModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setChannelModal(null)}>
              Batal
            </button>
            <button type="submit" form="channel-form" className="btn btn-primary" disabled={savingChannel}>
              {savingChannel ? 'Menyimpan…' : 'Simpan kanal'}
            </button>
          </>
        }
      >
        {channelError ? <ErrorBanner message={channelError} /> : null}
        <form id="channel-form" className="form-grid" onSubmit={submitChannel}>
          <label className="field">
            <span>Channel</span>
            <select
              className="select"
              required
              value={channelForm.channelId}
              disabled={channelModal === 'edit'}
              onChange={(e) => setChannelForm({ ...channelForm, channelId: e.target.value })}
            >
              <option value="">Pilih channel</option>
              {channelMaster.map((channel) => (
                <option key={channel.channel_id} value={channel.channel_id}>
                  {channel.channel_name}
                </option>
              ))}
            </select>
          </label>

          {isWhatsapp ? (
            <>
              <label className="field">
                <span>Alur WhatsApp</span>
                <select
                  className="select"
                  required
                  value={channelForm.routeType}
                  onChange={(e) => setChannelForm({ ...channelForm, routeType: e.target.value })}
                >
                  <option value="">Pilih alur</option>
                  <option value="DIRECT_TO_STORE">DIRECT_TO_STORE</option>
                  <option value="OPERATOR_JASTIP">OPERATOR_JASTIP</option>
                </select>
              </label>

              {channelForm.routeType === 'OPERATOR_JASTIP' ? (
                <label className="field">
                  <span>Operator Jastip</span>
                  <select
                    className="select"
                    required
                    value={channelForm.operatorId}
                    onChange={(e) => setChannelForm({ ...channelForm, operatorId: e.target.value })}
                  >
                    <option value="">Pilih operator</option>
                    {operators.map((operator) => (
                      <option key={operator.operator_id} value={operator.operator_id}>
                        {operator.operator_name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="field">
                <span>Kode flow bot</span>
                <input
                  type="text"
                  value={channelForm.botFlowCode}
                  onChange={(e) => setChannelForm({ ...channelForm, botFlowCode: e.target.value })}
                  placeholder="STORE_DIRECT / JASTIP_OPERATOR"
                />
              </label>
              <label className="field">
                <span>Nomor tujuan (E.164)</span>
                <input
                  type="tel"
                  value={channelForm.destinationNumber}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, destinationNumber: e.target.value })
                  }
                  placeholder="+6281234567890"
                />
              </label>
            </>
          ) : (
            <label className="field">
              <span>URL tujuan</span>
              <input
                type="url"
                value={channelForm.externalUrl}
                onChange={(e) => setChannelForm({ ...channelForm, externalUrl: e.target.value })}
                placeholder="https://shopee.co.id/toko-anda"
              />
            </label>
          )}

          <label className="field">
            <span>Prioritas</span>
            <input
              type="number"
              min={0}
              value={channelForm.priority}
              onChange={(e) => setChannelForm({ ...channelForm, priority: e.target.value })}
            />
            <small className="field-hint">Angka kecil tampil lebih dulu.</small>
          </label>
        </form>
      </Modal>
    </div>
  );
}
