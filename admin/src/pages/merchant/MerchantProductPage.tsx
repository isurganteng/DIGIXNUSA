import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Image as ImageIcon,
  Pencil,
  Plus,
  Power,
  Save,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ApiError,
  api,
  type CategoryRow,
  type MerchantProductDetail,
  type ProductPriceRow,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui';

const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'];
const PRICE_TYPES = ['RETAIL', 'WHOLESALE', 'PROMO', 'SPECIAL'];

interface ProductForm {
  productName: string;
  categoryId: string;
  sku: string;
  unit: string;
  description: string;
  status: string;
}

interface PriceForm {
  priceType: string;
  amount: string;
  minimumQuantity: string;
  validTo: string;
}

const EMPTY_PRICE: PriceForm = {
  priceType: 'RETAIL',
  amount: '',
  minimumQuantity: '1',
  validTo: '',
};

export function MerchantProductPage() {
  const { productId } = useParams<{ productId: string }>();
  const { token, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [product, setProduct] = useState<MerchantProductDetail | null>(null);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ProductForm>({
    productName: '',
    categoryId: '',
    sku: '',
    unit: '',
    description: '',
    status: 'DRAFT',
  });

  const [imageUrl, setImageUrl] = useState('');
  const [imagePrimary, setImagePrimary] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [priceModal, setPriceModal] = useState<'create' | 'edit' | null>(null);
  const [editingPrice, setEditingPrice] = useState<ProductPriceRow | null>(null);
  const [priceForm, setPriceForm] = useState<PriceForm>(EMPTY_PRICE);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [savingPrice, setSavingPrice] = useState(false);

  const load = async () => {
    if (!token || !productId) return;
    setLoading(true);
    setError(null);
    try {
      const [productResponse, categoryResponse] = await Promise.all([
        api.merchantProduct(token, productId),
        api.categories(),
      ]);
      setProduct(productResponse);
      setCategories(categoryResponse.data);
      setForm({
        productName: productResponse.product_name,
        categoryId: productResponse.category_id ?? '',
        sku: productResponse.sku ?? '',
        unit: productResponse.unit ?? '',
        description: productResponse.description ?? '',
        status: productResponse.status,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setError('Produk tidak ditemukan atau bukan milik Anda.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat produk.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, productId]);

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !productId) return;
    setSaving(true);
    try {
      const updated = await api.updateMerchantProduct(token, productId, {
        productName: form.productName.trim(),
        categoryId: form.categoryId || null,
        sku: form.sku.trim() || null,
        unit: form.unit.trim() || null,
        description: form.description.trim() || null,
        status: form.status,
      });
      setProduct(updated);
      toast.success('Produk diperbarui.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  const addImage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !productId || !imageUrl.trim()) return;
    setSavingImage(true);
    try {
      await api.addProductImage(token, productId, {
        imageUrl: imageUrl.trim(),
        isPrimary: imagePrimary,
      });
      setImageUrl('');
      setImagePrimary(false);
      toast.success('Gambar ditambahkan.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah gambar.');
    } finally {
      setSavingImage(false);
    }
  };

  const uploadImageFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !token || !productId) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran gambar maksimal 5 MB.');
      return;
    }

    setUploadingImage(true);
    try {
      const uploaded = await api.uploadImage(token, file);
      await api.addProductImage(token, productId, {
        imageUrl: uploaded.url,
        isPrimary: imagePrimary,
      });
      setImagePrimary(false);
      toast.success('Gambar berhasil diunggah.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingImage(false);
    }
  };

  const removeImage = async (imageId: string) => {
    if (!token || !productId) return;
    if (!window.confirm('Hapus gambar ini?')) return;
    try {
      await api.deleteProductImage(token, productId, imageId);
      toast.success('Gambar dihapus.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus gambar.');
    }
  };

  const openPriceCreate = () => {
    setEditingPrice(null);
    setPriceForm(EMPTY_PRICE);
    setPriceError(null);
    setPriceModal('create');
  };

  const openPriceEdit = (price: ProductPriceRow) => {
    setEditingPrice(price);
    setPriceForm({
      priceType: price.price_type,
      amount: String(price.amount),
      minimumQuantity: String(price.minimum_quantity),
      validTo: price.valid_to ? price.valid_to.slice(0, 10) : '',
    });
    setPriceError(null);
    setPriceModal('edit');
  };

  const submitPrice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !productId) return;
    setSavingPrice(true);
    setPriceError(null);
    try {
      if (priceModal === 'edit' && editingPrice) {
        await api.updateProductPrice(token, editingPrice.price_id, {
          amount: Number(priceForm.amount),
          minimumQuantity: Number(priceForm.minimumQuantity),
        });
        toast.success('Harga diperbarui dan tercatat di riwayat.');
      } else {
        await api.addProductPrice(token, productId, {
          priceType: priceForm.priceType,
          amount: Number(priceForm.amount),
          minimumQuantity: Number(priceForm.minimumQuantity) || 1,
          validTo: priceForm.validTo ? `${priceForm.validTo}T23:59:59Z` : null,
        });
        toast.success('Harga ditambahkan.');
      }
      setPriceModal(null);
      await load();
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : 'Gagal menyimpan harga.');
    } finally {
      setSavingPrice(false);
    }
  };

  const deactivatePrice = async (price: ProductPriceRow) => {
    if (!token) return;
    if (!window.confirm(`Nonaktifkan harga ${price.price_type}?`)) return;
    try {
      await api.deactivateProductPrice(token, price.price_id);
      toast.success('Harga dinonaktifkan.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menonaktifkan harga.');
    }
  };

  const archiveProduct = async () => {
    if (!token || !productId) return;
    if (!window.confirm('Arsipkan produk ini? Produk tidak akan tampil di katalog.')) return;
    try {
      await api.archiveMerchantProduct(token, productId);
      toast.success('Produk diarsipkan.');
      navigate('/merchant/products');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengarsipkan produk.');
    }
  };

  if (loading && !product) return <Spinner label="Memuat produk…" />;
  if (error || !product) {
    return (
      <div className="stack">
        <ErrorBanner message={error ?? 'Produk tidak ditemukan.'} />
        <Link to="/merchant/products" className="btn btn-ghost">
          <ArrowLeft size={16} /> Kembali ke produk
        </Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <Link to="/merchant/products" className="link-inline">
        <ArrowLeft size={14} /> Semua produk
      </Link>

      <PageHeader
        title={product.product_name}
        subtitle={`${product.store_name}${product.category_name ? ` · ${product.category_name}` : ''}`}
        actions={
          <>
            <Badge value={product.status} />
            {product.status !== 'ARCHIVED' ? (
              <button type="button" className="btn btn-ghost" onClick={() => void archiveProduct()}>
                <Trash2 size={15} /> Arsipkan
              </button>
            ) : null}
          </>
        }
      />

      <div className="merchant-detail-grid">
        <section className="card">
          <div className="card-head">
            <h2>Informasi produk</h2>
          </div>
          <form className="form-grid" onSubmit={saveProduct}>
            <label className="field">
              <span>Nama produk</span>
              <input
                type="text"
                required
                minLength={2}
                value={form.productName}
                onChange={(event) => setForm({ ...form, productName: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Kategori</span>
              <select
                className="select"
                value={form.categoryId}
                onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
              >
                <option value="">Tanpa kategori</option>
                {categories.map((category) => (
                  <option key={category.category_id} value={category.category_id}>
                    {category.category_name}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-row">
              <label className="field">
                <span>SKU</span>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(event) => setForm({ ...form, sku: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Satuan</span>
                <input
                  type="text"
                  value={form.unit}
                  onChange={(event) => setForm({ ...form, unit: event.target.value })}
                />
              </label>
            </div>
            <label className="field">
              <span>Deskripsi</span>
              <textarea
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select
                className="select"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                {PRODUCT_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} /> {saving ? 'Menyimpan…' : 'Simpan produk'}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Harga</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={openPriceCreate}>
              <Plus size={15} /> Tambah harga
            </button>
          </div>

          {product.prices.length === 0 ? (
            <EmptyState
              icon={<Tag size={24} />}
              title="Belum ada harga"
              description="Tambahkan minimal harga RETAIL agar produk tampil di katalog."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tipe</th>
                    <th>Harga</th>
                    <th>Min</th>
                    <th>Status</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {product.prices.map((price) => (
                    <tr key={price.price_id}>
                      <td>
                        <span className={`badge ${price.price_type === 'PROMO' ? 'badge-amber' : price.price_type === 'RETAIL' ? 'badge-teal' : 'badge-blue'}`}>
                          {price.price_type}
                        </span>
                      </td>
                      <td><strong>{formatCurrency(price.amount)}</strong></td>
                      <td>{formatNumber(price.minimum_quantity)}</td>
                      <td><Badge value={price.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                      <td className="align-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-button"
                            title="Ubah harga"
                            aria-label="Ubah harga"
                            onClick={() => openPriceEdit(price)}
                          >
                            <Pencil size={15} />
                          </button>
                          {price.is_active ? (
                            <button
                              type="button"
                              className="icon-button"
                              title="Nonaktifkan harga"
                              aria-label="Nonaktifkan harga"
                              onClick={() => void deactivatePrice(price)}
                            >
                              <Power size={15} />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Gambar produk</h2>
        </div>

        <div className="upload-row">
          <label className="btn btn-primary btn-sm upload-button">
            <Upload size={15} />
            {uploadingImage ? 'Mengunggah…' : 'Unggah gambar'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={uploadImageFile}
              disabled={uploadingImage}
            />
          </label>
          <span className="hint-text inline">JPEG, PNG, atau WebP · maksimal 5 MB</span>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={imagePrimary}
              onChange={(event) => setImagePrimary(event.target.checked)}
            />
            Jadikan gambar utama
          </label>
        </div>

        <form className="inline-form" onSubmit={addImage}>
          <div className="input-with-icon">
            <ImageIcon size={16} />
            <input
              type="url"
              required
              placeholder="atau tempel URL gambar: https://cdn.example.com/produk.jpg"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-ghost btn-sm" disabled={savingImage}>
            {savingImage ? 'Menyimpan…' : 'Tambah dari URL'}
          </button>
        </form>

        {product.images.length === 0 ? (
          <p className="hint-text">Belum ada gambar. Katalog akan memakai placeholder inisial.</p>
        ) : (
          <div className="image-grid">
            {product.images.map((image) => (
              <figure key={image.image_id} className="image-card">
                <div className="image-card-media">
                  <ImageIcon size={22} />
                  <img
                    src={image.image_url}
                    alt=""
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
                <figcaption>
                  {image.is_primary ? <Badge value="UTAMA" tone="teal" /> : null}
                  <span className="image-url">{image.image_url}</span>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => void removeImage(image.image_id)}
                    title="Hapus gambar"
                  >
                    <Trash2 size={15} />
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Riwayat harga</h2>
        </div>
        {product.priceHistory.length === 0 ? (
          <EmptyState
            icon={<Tag size={24} />}
            title="Belum ada riwayat"
            description="Setiap perubahan harga akan tercatat otomatis."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tipe</th>
                  <th>Harga lama</th>
                  <th>Harga baru</th>
                  <th>Diubah</th>
                </tr>
              </thead>
              <tbody>
                {product.priceHistory.map((history) => (
                  <tr key={history.history_id}>
                    <td>{history.price_type}</td>
                    <td>{history.old_amount ? formatCurrency(history.old_amount) : '—'}</td>
                    <td><strong>{formatCurrency(history.new_amount)}</strong></td>
                    <td className="muted">{formatDateTime(history.changed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint-text">Terakhir diperbarui {formatDate(product.updated_at)}.</p>
      </section>

      <Modal
        open={priceModal !== null}
        title={priceModal === 'edit' ? 'Ubah harga' : 'Tambah harga'}
        description="Perubahan harga otomatis tercatat di riwayat audit."
        onClose={() => setPriceModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setPriceModal(null)}>
              Batal
            </button>
            <button type="submit" form="price-form" className="btn btn-primary" disabled={savingPrice}>
              {savingPrice ? 'Menyimpan…' : 'Simpan harga'}
            </button>
          </>
        }
      >
        {priceError ? <ErrorBanner message={priceError} /> : null}
        <form id="price-form" className="form-grid" onSubmit={submitPrice}>
          <label className="field">
            <span>Tipe harga</span>
            <select
              className="select"
              disabled={priceModal === 'edit'}
              value={priceForm.priceType}
              onChange={(event) => setPriceForm({ ...priceForm, priceType: event.target.value })}
            >
              {PRICE_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label className="field">
              <span>Harga (IDR)</span>
              <input
                type="number"
                min={0}
                required
                value={priceForm.amount}
                onChange={(event) => setPriceForm({ ...priceForm, amount: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Minimum qty</span>
              <input
                type="number"
                min={0.01}
                step="0.01"
                value={priceForm.minimumQuantity}
                onChange={(event) =>
                  setPriceForm({ ...priceForm, minimumQuantity: event.target.value })
                }
              />
            </label>
          </div>
          {priceModal === 'create' ? (
            <label className="field">
              <span>Berlaku sampai (opsional)</span>
              <input
                type="date"
                value={priceForm.validTo}
                onChange={(event) => setPriceForm({ ...priceForm, validTo: event.target.value })}
              />
            </label>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
