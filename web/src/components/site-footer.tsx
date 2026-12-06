import Link from 'next/link';
import { MapPin } from 'lucide-react';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <div className="brand">
            <span className="brand-mark">D</span>
            <span className="brand-text">
              <strong>DIGIXNUSA</strong>
              <small>Katalog Digital Pasar</small>
            </span>
          </div>
          <p>
            Menghubungkan pembeli dengan toko dan kios pasar lokal. Katalog ini
            tidak memproses pembayaran; transaksi dilakukan melalui kanal resmi
            masing-masing toko.
          </p>
        </div>

        <div className="footer-links">
          <div>
            <strong>Jelajahi</strong>
            <Link href="/products">Semua produk</Link>
            <Link href="/stores">Toko</Link>
            <Link href="/markets">Pasar & denah</Link>
          </div>
          <div>
            <strong>Untuk merchant</strong>
            <Link href="/products">Cara berjualan</Link>
            <Link href="/markets">Daftar pasar</Link>
            <span className="footer-muted">Dashboard merchant segera hadir</span>
          </div>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} DIGIXNUSA. Seluruh hak cipta dilindungi.</span>
        <span className="footer-location">
          <MapPin size={14} /> Pasar Digital Nusantara
        </span>
      </div>
    </footer>
  );
}
