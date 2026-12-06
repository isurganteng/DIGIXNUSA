import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { homePathFor, useAuth } from '../lib/auth';

export function NotFoundPage() {
  const { user } = useAuth();
  const target = homePathFor(user?.role);

  return (
    <div className="notfound">
      <Compass size={40} />
      <h1>Halaman tidak ditemukan</h1>
      <p>Menu yang Anda tuju tidak tersedia di console.</p>
      <Link to={target} className="btn btn-primary">
        Kembali ke {user?.role === 'MERCHANT' ? 'ringkasan' : 'dashboard'}
      </Link>
    </div>
  );
}
