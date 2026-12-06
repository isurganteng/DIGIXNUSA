import Link from 'next/link';
import { Search, Store } from 'lucide-react';
import { AccountLink } from './account-link';

const NAV = [
  { href: '/products', label: 'Katalog' },
  { href: '/stores', label: 'Toko' },
  { href: '/markets', label: 'Pasar' },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="DIGIXNUSA beranda">
          <span className="brand-mark">D</span>
          <span className="brand-text">
            <strong>DIGIXNUSA</strong>
            <small>Katalog Digital Pasar</small>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Navigasi utama">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="nav-link">
              {item.label}
            </Link>
          ))}
        </nav>

        <form className="header-search" action="/products" method="get" role="search">
          <Search size={17} aria-hidden />
          <input
            type="search"
            name="q"
            placeholder="Cari produk atau toko…"
            aria-label="Cari produk atau toko"
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Cari
          </button>
        </form>

        <div className="header-actions">
          <Link href="/markets" className="btn btn-outline btn-sm header-market-link">
            <Store size={15} />
            Denah pasar
          </Link>
          <AccountLink />
        </div>
      </div>
    </header>
  );
}
