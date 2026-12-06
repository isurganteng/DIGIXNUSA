import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Plus, RefreshCw, Search } from 'lucide-react';
import {
  ApiError,
  api,
  type CategoryRow,
  type MerchantProductRow,
  type MerchantStoreRow,
  type Paginated,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatNumber, initials } from '../../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../../components/ui';

const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

interface ProductForm {
  storeId: string;
  categoryId: string;
  productName: string;
  sku: string;
  unit: string;
  description: string;
  status: string;
  retailPrice: string;
  promoPrice: string;
}

const EMPTY_FORM: ProductForm = {
  storeId: '',
  categoryId: '',
  productName: '',
  sku: '',
  unit: '',
  description: '',
  status: 'DRAFT',
  retailPrice: '',
  promoPrice: '',
};

export function MerchantProductsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStore = searchParams.get('storeId') ?? '';

  const [stores, setStores] = useState<MerchantStoreRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [storeId, setStoreId] = useState(initialStore);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<MerchantProductRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductForm>({ ...EMPTY_FORM, storeId: initialStore });
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.merchantProducts(token, {
        q: debouncedSearch || undefined,
        status: status || undefined,
        storeId: storeId || undefined,
        page,
        limit: 10,
      });
      setResult(response);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat produk.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    void Promise.all([api.merchantStores(token), api.categories()])
      .then(([storeResponse, categoryResponse]) => {
        setStores(storeResponse.data);
        setCategories(categoryResponse.data);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, debouncedSearch, status, storeId, page]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, storeId]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, storeId: storeId || stores[0]?.store_id || '' });
    setFormError(null);
    setModalOpen(true);
  };

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setCreating(true);
    setFormError(null);

    const prices: Record<string, unknown>[] = [];
    if (form.retailPrice) {
      prices.push({ priceType: 'RETAIL', amount: Number(form.retailPrice) });
    }
    if (form.promoPrice) {
      prices.push({ priceType: 'PROMO', amount: Number(form.promoPrice) });
    }

    try {
      const created = await api.createMerchantProduct(token, {
        storeId: form.storeId,
        categoryId: form.categoryId || null,
        productName: form.productName.trim(),
        sku: form.sku.trim() || null,
        unit: form.unit.trim() || null,
        description: form.description.trim() || null,
        status: form.status,
        prices,
      });
      toast.success('Produk berhasil dibuat.');
      setModalOpen(false);
      navigate(`/merchant/products/${created.product_id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat produk.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Produk"
        subtitle="Kelola produk, harga, dan gambar untuk toko Anda."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={16} className={loading ? 'spin' : undefined} />
              Muat ulang
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreate}
              disabled={stores.length === 0}
            >
              <Plus size={16} />
              Produk baru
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
              placeholder="Cari nama produk…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            className="select"
            value={storeId}
            onChange={(event) => setStoreId(event.target.value)}
            aria-label="Filter toko"
          >
            <option value="">Semua toko</option>
            {stores.map((store) => (
              <option key={store.store_id} value={store.store_id}>{store.store_name}</option>
            ))}
          </select>
          <select
            className="select"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter status"
          >
            <option value="">Semua status</option>
            {PRODUCT_STATUSES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${formatNumber(result.meta.total)} produk` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat produk…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<Package size={26} />}
            title="Belum ada produk"
            description="Tambahkan produk pertama untuk tampil di katalog publik."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Toko</th>
                    <th>SKU</th>
                    <th>Harga retail</th>
                    <th>Status</th>
                    <th>Diperbarui</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((product) => (
                    <tr key={product.product_id}>
                      <td>
                        <div className="cell-main">
                          <span className="table-avatar">
                            {initials(product.product_name, product.product_id)}
                          </span>
                          <strong>{product.product_name}</strong>
                        </div>
                      </td>
                      <td>{product.store_name}</td>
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
        title="Produk baru"
        description="Produk akan tampil di katalog setelah berstatus ACTIVE."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="create-product-form" className="btn btn-primary" disabled={creating}>
              {creating ? 'Menyimpan…' : 'Simpan produk'}
            </button>
          </>
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}
        <form id="create-product-form" className="form-grid" onSubmit={submitCreate}>
          <label className="field">
            <span>Toko</span>
            <select
              className="select"
              required
              value={form.storeId}
              onChange={(event) => setForm({ ...form, storeId: event.target.value })}
            >
              <option value="">Pilih toko</option>
              {stores.map((store) => (
                <option key={store.store_id} value={store.store_id}>{store.store_name}</option>
              ))}
            </select>
          </label>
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
                placeholder="Opsional"
              />
            </label>
            <label className="field">
              <span>Satuan</span>
              <input
                type="text"
                value={form.unit}
                onChange={(event) => setForm({ ...form, unit: event.target.value })}
                placeholder="porsi / pcs"
              />
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              <span>Harga retail</span>
              <input
                type="number"
                min={0}
                value={form.retailPrice}
                onChange={(event) => setForm({ ...form, retailPrice: event.target.value })}
                placeholder="25000"
              />
            </label>
            <label className="field">
              <span>Harga promo</span>
              <input
                type="number"
                min={0}
                value={form.promoPrice}
                onChange={(event) => setForm({ ...form, promoPrice: event.target.value })}
                placeholder="Opsional"
              />
            </label>
          </div>
          <label className="field">
            <span>Deskripsi</span>
            <textarea
              rows={3}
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
              {PRODUCT_STATUSES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
        </form>
      </Modal>
    </div>
  );
}
