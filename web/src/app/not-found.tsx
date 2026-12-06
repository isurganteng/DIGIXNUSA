import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="container not-found">
      <Compass size={44} />
      <h1>Halaman tidak ditemukan</h1>
      <p>Produk, toko, atau pasar yang kamu cari mungkin sudah tidak tersedia.</p>
      <div className="not-found-actions">
        <Link href="/products" className="btn btn-primary">
          Jelajahi katalog
        </Link>
        <Link href="/" className="btn btn-outline">
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}
