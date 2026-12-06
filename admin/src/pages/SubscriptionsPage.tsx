import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, RefreshCw, Search, Wifi } from 'lucide-react';
import {
  ApiError,
  api,
  type Paginated,
  type SubscriptionRow,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatCurrency, formatDate, formatNumber, initials } from '../lib/format';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

type Tab = 'catalog' | 'internet';

const SUB_STATUSES = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'];

interface InvoiceForm {
  amount: string;
  taxAmount: string;
  dueAt: string;
}

const EMPTY_INVOICE: InvoiceForm = { amount: '', taxAmount: '0', dueAt: '' };

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function SubscriptionsPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('catalog');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<SubscriptionRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [invoiceTarget, setInvoiceTarget] = useState<SubscriptionRow | null>(null);
  const [invoiceForm, setInvoiceForm] = useState<InvoiceForm>(EMPTY_INVOICE);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState(false);

  const debouncedSearch = useDebounced(search);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const params = {
        q: debouncedSearch || undefined,
        status: status || undefined,
        page,
        limit: 10,
      };
      setResult(
        tab === 'catalog'
          ? await api.catalogSubscriptions(token, params)
          : await api.internetSubscriptions(token, params),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat langganan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, tab, debouncedSearch, status, page]);

  useEffect(() => {
    setPage(1);
  }, [tab, debouncedSearch, status]);

  const changeStatus = async (subscription: SubscriptionRow, nextStatus: string) => {
    if (!token || nextStatus === subscription.status) return;
    setSavingId(subscription.subscription_id);
    try {
      if (tab === 'catalog') {
        await api.updateCatalogSubscription(token, subscription.subscription_id, nextStatus);
      } else {
        await api.updateInternetSubscription(token, subscription.subscription_id, nextStatus);
      }
      toast.success(`Status langganan ${subscription.store_name} diubah ke ${nextStatus}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setSavingId(null);
    }
  };

  const openInvoice = (subscription: SubscriptionRow) => {
    setInvoiceTarget(subscription);
    setInvoiceForm({
      amount: String(subscription.price),
      taxAmount: '0',
      dueAt: '',
    });
    setInvoiceError(null);
  };

  const submitInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !invoiceTarget) return;
    setCreatingInvoice(true);
    setInvoiceError(null);
    try {
      const body: Record<string, unknown> = {
        amount: Number(invoiceForm.amount),
        taxAmount: Number(invoiceForm.taxAmount) || 0,
      };
      if (invoiceForm.dueAt) body.dueAt = `${invoiceForm.dueAt}T23:59:59Z`;

      if (tab === 'catalog') {
        await api.createCatalogInvoice(token, invoiceTarget.subscription_id, body);
      } else {
        await api.createInternetInvoice(token, invoiceTarget.subscription_id, body);
      }
      toast.success('Invoice berhasil dibuat.');
      setInvoiceTarget(null);
      await load();
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Gagal membuat invoice.');
    } finally {
      setCreatingInvoice(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Langganan"
        subtitle="Kelola langganan katalog dan layanan internet per toko."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            Muat ulang
          </button>
        }
      />

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'catalog'}
          className={`tab ${tab === 'catalog' ? 'active' : ''}`}
          onClick={() => setTab('catalog')}
        >
          <CreditCard size={16} /> Katalog
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'internet'}
          className={`tab ${tab === 'internet' ? 'active' : ''}`}
          onClick={() => setTab('internet')}
        >
          <Wifi size={16} /> Internet
        </button>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="input-with-icon toolbar-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari toko atau paket…"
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
            {SUB_STATUSES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${formatNumber(result.meta.total)} langganan` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat langganan…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={tab === 'catalog' ? <CreditCard size={26} /> : <Wifi size={26} />}
            title="Tidak ada langganan"
            description="Langganan toko akan tampil di sini."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Toko</th>
                    <th>Paket</th>
                    <th>Harga</th>
                    <th>Status</th>
                    <th>Tagihan</th>
                    <th>Terbuka</th>
                    <th>Berikutnya</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((subscription) => (
                    <tr key={subscription.subscription_id}>
                      <td>
                        <div className="cell-main">
                          <span className="table-avatar">
                            {initials(subscription.store_name, subscription.store_slug)}
                          </span>
                          <div>
                            <strong>{subscription.store_name}</strong>
                            <span className="muted">/{subscription.store_slug}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {subscription.package_name}
                        <span className="muted block">
                          {subscription.billing_period}
                          {tab === 'internet' && subscription.bandwidth_down_mbps
                            ? ` · ${formatNumber(subscription.bandwidth_down_mbps)} Mbps`
                            : ''}
                          {tab === 'internet' && subscription.service_count
                            ? ` · ${formatNumber(subscription.service_count)} layanan`
                            : ''}
                        </span>
                      </td>
                      <td>{formatCurrency(subscription.price)}</td>
                      <td>
                        <select
                          className="select select-sm"
                          value={subscription.status}
                          disabled={savingId === subscription.subscription_id}
                          onChange={(event) => void changeStatus(subscription, event.target.value)}
                        >
                          {SUB_STATUSES.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </td>
                      <td>{formatNumber(subscription.invoice_count)}</td>
                      <td>
                        {Number(subscription.outstanding_total) > 0 ? (
                          <strong className="text-amber">
                            {formatCurrency(subscription.outstanding_total)}
                          </strong>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="muted">{formatDate(subscription.next_billing_at)}</td>
                      <td className="align-right">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openInvoice(subscription)}
                        >
                          Buat invoice
                        </button>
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
        open={invoiceTarget !== null}
        title="Buat invoice"
        description={
          invoiceTarget
            ? `${invoiceTarget.store_name} · ${invoiceTarget.package_name}`
            : undefined
        }
        onClose={() => setInvoiceTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setInvoiceTarget(null)}>
              Batal
            </button>
            <button type="submit" form="invoice-form" className="btn btn-primary" disabled={creatingInvoice}>
              {creatingInvoice ? 'Menyimpan…' : 'Terbitkan invoice'}
            </button>
          </>
        }
      >
        {invoiceError ? <ErrorBanner message={invoiceError} /> : null}
        <form id="invoice-form" className="form-grid" onSubmit={submitInvoice}>
          <div className="form-row">
            <label className="field">
              <span>Nominal (IDR)</span>
              <input
                type="number"
                min={0}
                required
                value={invoiceForm.amount}
                onChange={(event) => setInvoiceForm({ ...invoiceForm, amount: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Pajak (IDR)</span>
              <input
                type="number"
                min={0}
                value={invoiceForm.taxAmount}
                onChange={(event) => setInvoiceForm({ ...invoiceForm, taxAmount: event.target.value })}
              />
            </label>
          </div>
          <label className="field">
            <span>Jatuh tempo (opsional)</span>
            <input
              type="date"
              value={invoiceForm.dueAt}
              onChange={(event) => setInvoiceForm({ ...invoiceForm, dueAt: event.target.value })}
            />
            <small className="field-hint">Default 14 hari dari sekarang.</small>
          </label>
          <div className="invoice-total-preview">
            Total tagihan:{' '}
            <strong>
              {formatCurrency(
                (Number(invoiceForm.amount) || 0) + (Number(invoiceForm.taxAmount) || 0),
              )}
            </strong>
          </div>
        </form>
      </Modal>
    </div>
  );
}
