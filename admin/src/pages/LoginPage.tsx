import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { ApiError } from '../lib/api';
import { homePathFor, useAuth } from '../lib/auth';
import { ErrorBanner } from '../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      navigate(homePathFor(user.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 401
            ? 'Email atau password salah.'
            : err.status === 403
              ? err.message
              : err.message,
        );
      } else {
        setError('Terjadi kesalahan. Coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role: 'admin' | 'merchant') => {
    if (role === 'admin') {
      setEmail('admin@digixnusa.id');
      setPassword('Admin#12345');
    } else {
      setEmail('merchant@digixnusa.id');
      setPassword('Merchant#12345');
    }
    setError(null);
  };

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="login-brand">
          <div className="brand-mark large">D</div>
          <div>
            <strong>DIGIXNUSA</strong>
            <span>Digital Catalog Platform</span>
          </div>
        </div>

        <div className="login-hero">
          <h1>Kelola katalog digital pasar dalam satu dashboard.</h1>
          <p>
            Pantau toko, produk, merchant, dan langganan. Semua data v1.2 tersaji
            real-time langsung dari PostgreSQL.
          </p>

          <ul className="login-features">
            <li>
              <span className="feature-icon"><Store size={18} /></span>
              <div>
                <strong>Kontrol toko & produk</strong>
                <span>Status publikasi, harga, dan kanal pemesanan.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon"><Users size={18} /></span>
              <div>
                <strong>Manajemen merchant</strong>
                <span>Verifikasi identitas dan akses toko.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon"><BarChart3 size={18} /></span>
              <div>
                <strong>Ringkasan operasional</strong>
                <span>Statistik pengguna, langganan, dan ulasan.</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="login-aside-footer">
          <ShieldCheck size={16} />
          <span>Akses admin & merchant DIGIXNUSA</span>
        </div>
      </aside>

      <main className="login-panel">
        <div className="login-card">
          <div className="login-card-head">
            <div className="brand-mark small mobile-brand">D</div>
            <h2>Masuk ke Console</h2>
            <p>Gunakan akun admin atau merchant DIGIXNUSA.</p>
          </div>

          {error ? <ErrorBanner message={error} /> : null}

          <form onSubmit={handleSubmit} className="login-form">
            <label className="field">
              <span>Email</span>
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="admin@digixnusa.id"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </label>

            <label className="field">
              <span>Password</span>
              <div className="input-with-icon">
                <Lock size={17} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Memproses…' : 'Masuk'}
              {!submitting ? <ArrowRight size={17} /> : null}
            </button>
          </form>

          <div className="login-demo">
            <div>
              <strong>Akun demo</strong>
              <span>Admin · Merchant</span>
            </div>
            <div className="login-demo-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => fillDemo('admin')}>
                Admin
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fillDemo('merchant')}
              >
                Merchant
              </button>
            </div>
          </div>

          <p className="login-footnote">
            Ganti akun demo dan <code>JWT_SECRET</code> sebelum produksi.
          </p>
        </div>
      </main>
    </div>
  );
}
