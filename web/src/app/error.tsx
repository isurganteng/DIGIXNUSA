'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { CloudOff, RefreshCw, ServerCrash } from 'lucide-react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Catalog render error:', error);
  }, [error]);

  const networkIssue =
    error.message.includes('terhubung') || error.message.includes('fetch');

  return (
    <div className="container error-page">
      <span className="error-icon">
        {networkIssue ? <CloudOff size={30} /> : <ServerCrash size={30} />}
      </span>
      <h1>{networkIssue ? 'Katalog sedang tidak tersedia' : 'Terjadi kesalahan'}</h1>
      <p>
        {networkIssue
          ? 'Server katalog belum dapat dihubungi. Pastikan API DIGIXNUSA berjalan di port 3000, lalu coba lagi.'
          : 'Kami gagal memuat halaman ini. Silakan coba beberapa saat lagi.'}
      </p>
      {process.env.NODE_ENV === 'development' ? (
        <code className="error-detail">{error.message}</code>
      ) : null}
      <div className="error-actions">
        <button type="button" className="btn btn-primary" onClick={reset}>
          <RefreshCw size={16} /> Coba lagi
        </button>
        <Link href="/" className="btn btn-outline">
          Kembali ke beranda
        </Link>
      </div>
      <p className="error-hint">
        Menjalankan lokal: <code>cd api &amp;&amp; npm run dev</code> lalu{' '}
        <code>cd web &amp;&amp; npm run dev</code>.
      </p>
    </div>
  );
}
