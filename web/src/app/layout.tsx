import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { VisitorAuthProvider } from '@/lib/visitor-auth';
import './globals.css';

const siteUrl =
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  'http://localhost:3001';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'DIGIXNUSA — Katalog Digital Pasar',
    template: '%s · DIGIXNUSA',
  },
  description:
    'Temukan produk, toko, dan kios dari pasar digital Nusantara. Lihat harga, denah pasar, dan hubungi penjual lewat WhatsApp atau Jastip.',
  keywords: ['katalog digital', 'pasar', 'produk lokal', 'UMKM', 'DIGIXNUSA'],
  openGraph: {
    type: 'website',
    siteName: 'DIGIXNUSA',
    title: 'DIGIXNUSA — Katalog Digital Pasar',
    description: 'Katalog produk dan toko dari pasar digital Nusantara.',
    url: siteUrl,
    locale: 'id_ID',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DIGIXNUSA — Katalog Digital Pasar',
    description: 'Katalog produk dan toko dari pasar digital Nusantara.',
  },
};

export const viewport: Viewport = {
  themeColor: '#0f766e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <a href="#main" className="skip-link">
          Lewati ke konten
        </a>
        <VisitorAuthProvider>
          <SiteHeader />
          <main id="main">{children}</main>
          <SiteFooter />
        </VisitorAuthProvider>
        <div className="mobile-search-bar">
          <form action="/products" method="get">
            <input name="q" placeholder="Cari produk atau toko…" aria-label="Cari katalog" />
            <button type="submit" className="btn btn-primary btn-sm">
              Cari
            </button>
          </form>
          <Link href="/products" className="btn btn-outline btn-sm">
            Jelajahi
          </Link>
        </div>
      </body>
    </html>
  );
}
