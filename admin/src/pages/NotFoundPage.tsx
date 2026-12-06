import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="notfound">
      <Compass size={40} />
      <h1>Halaman tidak ditemukan</h1>
      <p>Menu yang Anda tuju tidak tersedia di dashboard admin.</p>
      <Link to="/dashboard" className="btn btn-primary">Kembali ke dashboard</Link>
    </div>
  );
}
