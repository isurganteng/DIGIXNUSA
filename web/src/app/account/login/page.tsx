'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Lock, Mail, Phone, UserRound } from 'lucide-react';
import { useVisitorAuth } from '@/lib/visitor-auth';
import { VisitorApiError } from '@/lib/visitor-api';

type Mode = 'login' | 'register';

export default function VisitorLoginPage() {
  const { user, loading, login, register } = useVisitorAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [marketing, setMarketing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace('/account');
  }, [loading, user, router]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim() || undefined,
          marketingOptIn: marketing,
        });
      }
      router.push('/account');
    } catch (err) {
      if (err instanceof VisitorApiError) {
        setError(
          err.status === 401
            ? 'Email atau password salah.'
            : err.status === 409
              ? 'Email sudah terdaftar.'
              : err.message,
        );
      } else {
        setError('Terjadi kesalahan. Coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="account-login">
      <aside className="account-login-aside">
        <span className="eyebrow light">Akun pengunjung</span>
        <h1>Klaim pembelian dan tulis ulasan yang dipercaya.</h1>
        <p>
          Simpan riwayat klaim, atur preferensi pemasaran, dan beri ulasan hanya
          untuk transaksi yang sudah terverifikasi.
        </p>
        <ul className="account-benefits">
          <li>Klaim pembelian dari WhatsApp, marketplace, atau Jastip.</li>
          <li>Ulasan tampil setelah diverifikasi admin.</li>
          <li>Kontrol consent per channel kapan saja.</li>
        </ul>
      </aside>

      <main className="account-login-panel">
        <div className="account-card">
          {error ? <div className="account-error">{error}</div> : null}

          <div className="account-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`account-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`account-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              Daftar
            </button>
          </div>

          <h2>{mode === 'login' ? 'Masuk ke akun Anda' : 'Buat akun pengunjung'}</h2>
          <p className="account-sub">
            {mode === 'login'
              ? 'Lanjutkan klaim pembelian dan ulasan Anda.'
              : 'Gratis. Dibutuhkan untuk klaim pembelian dan ulasan.'}
          </p>

          <form onSubmit={submit} className="account-form">
            {mode === 'register' ? (
              <label className="field">
                <span>Nama lengkap</span>
                <div className="input-with-icon">
                  <UserRound size={17} />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Nama Anda"
                  />
                </div>
              </label>
            ) : null}

            <label className="field">
              <span>Email</span>
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@email.com"
                />
              </div>
            </label>

            <label className="field">
              <span>Password</span>
              <div className="input-with-icon">
                <Lock size={17} />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Password'}
                />
              </div>
            </label>

            {mode === 'register' ? (
              <>
                <label className="field">
                  <span>Nomor WhatsApp (opsional)</span>
                  <div className="input-with-icon">
                    <Phone size={17} />
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(event) => setPhoneNumber(event.target.value)}
                      placeholder="+6281234567890"
                    />
                  </div>
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={marketing}
                    onChange={(event) => setMarketing(event.target.checked)}
                  />
                  Saya setuju menerima info promo via WhatsApp.
                </label>
              </>
            ) : null}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'}
              {!submitting ? <ArrowRight size={17} /> : null}
            </button>
          </form>

          <p className="account-foot">
            Dengan melanjutkan, Anda menyetujui penggunaan data untuk verifikasi
            pembelian dan moderasi ulasan. <Link href="/">Kembali ke katalog</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
