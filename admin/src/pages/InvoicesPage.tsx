import { useEffect, useState } from 'react';
import { Ban, Check, CreditCard, ReceiptText, RefreshCw, Search, Wifi } from 'lucide-react';
import {
  ApiError,
  api,
  type InvoiceRow,
  type Paginated,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  Spinner,
  useToast,
} from '../components/ui';

type Tab = 'catalog' | 'internet';

const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'PAID', 'VOID', 'OVERDUE'];

function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function InvoicesPage() {
  const { token, logout } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('catalog');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paginated<InvoiceRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workingId, setWorkingId] = useState<string | null>(null);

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
        limit: 12,
      };
      setResult(
        tab === 'catalog'
          ? await api.catalogInvoices(token, params)
          : await api.internetInvoices(token, params),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat invoice.');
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

  const act = async (invoice: InvoiceRow, nextStatus: 'PAID' | 'VOID') => {
    if (!token) return;
    if (nextStatus === 'VOID' && !window.confirm('Void invoice ini?')) return;

    setWorkingId(invoice.invoice_id);
    try {
      if (tab === 'catalog') {
        await api.updateCatalogInvoice(token, invoice.invoice_id, nextStatus);
      } else {
        await api.updateInternetInvoice(token, invoice.invoice_id, nextStatus);
      }
      toast.success(nextStatus === 'PAID' ? 'Invoice ditandai lunas.' : 'Invoice di-void.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui invoice.');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Invoice"
        subtitle="Tagihan langganan katalog dan internet, terpisah per jenis layanan."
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
              placeholder="Cari nomor invoice, toko, paket…"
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
            {INVOICE_STATUSES.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <span className="toolbar-meta">
            {result ? `${formatNumber(result.meta.total)} invoice` : null}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        {loading && !result ? (
          <Spinner label="Memuat invoice…" />
        ) : result && result.data.length === 0 ? (
          <EmptyState
            icon={<ReceiptText size={26} />}
            title="Tidak ada invoice"
            description="Invoice yang diterbitkan akan tampil di sini."
          />
        ) : result ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Toko</th>
                    <th>Paket</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Jatuh tempo</th>
                    <th>Dibayar</th>
                    <th className="align-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((invoice) => (
                    <tr key={invoice.invoice_id}>
                      <td>
                        <strong>{invoice.invoice_number}</strong>
                        <span className="muted block">
                          {formatNumber(invoice.amount)} + pajak {formatNumber(invoice.tax_amount)}
                        </span>
                      </td>
                      <td>
                        {invoice.store_name}
                        <span className="muted block">/{invoice.store_slug}</span>
                      </td>
                      <td>
                        {invoice.package_name}
                        <span className="muted block">{invoice.billing_period}</span>
                      </td>
                      <td><strong>{formatCurrency(invoice.total_amount)}</strong></td>
                      <td><Badge value={invoice.status} /></td>
                      <td className="muted">{formatDate(invoice.due_at)}</td>
                      <td className="muted">{formatDate(invoice.paid_at)}</td>
                      <td className="align-right">
                        <div className="row-actions">
                          {invoice.status !== 'PAID' && invoice.status !== 'VOID' ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={workingId === invoice.invoice_id}
                              onClick={() => void act(invoice, 'PAID')}
                            >
                              <Check size={14} /> Lunas
                            </button>
                          ) : null}
                          {invoice.status !== 'VOID' && invoice.status !== 'PAID' ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={workingId === invoice.invoice_id}
                              onClick={() => void act(invoice, 'VOID')}
                            >
                              <Ban size={14} /> Void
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
