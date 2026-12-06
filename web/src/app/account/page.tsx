'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  MessageSquare,
  Package,
  ShieldCheck,
  Star,
  Upload,
  UserRound,
} from 'lucide-react';
import { useVisitorAuth } from '@/lib/visitor-auth';
import {
  VisitorApiError,
  visitorApi,
  type ClaimRow,
  type ConsentRow,
  type PublicChannel,
  type StoreOption,
  type ProductOption,
  type VisitorReview,
} from '@/lib/visitor-api';

type Tab = 'claims' | 'reviews' | 'profile';
type Target = 'STORE' | 'PRODUCT';

const STATUS_CLASS: Record<string, string> = {
  PENDING: 'badge badge-amber',
  VERIFIED: 'badge badge-green',
  REJECTED: 'badge badge-red',
  APPROVED: 'badge badge-green',
};

function statusBadge(status: string) {
  return <span className={STATUS_CLASS[status] ?? 'badge badge-slate'}>{status}</span>;
}

export default function AccountPage() {
  const { user, profile, token, loading, logout, setProfile } = useVisitorAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('claims');
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [reviews, setReviews] = useState<VisitorReview[]>([]);
  const [consents, setConsents] = useState<ConsentRow[]>([]);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [channels, setChannels] = useState<PublicChannel[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [claimStore, setClaimStore] = useState('');
  const [claimProduct, setClaimProduct] = useState('');
  const [claimChannel, setClaimChannel] = useState('');
  const [orderRef, setOrderRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const [reviewClaim, setReviewClaim] = useState<ClaimRow | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewTarget, setReviewTarget] = useState<Target>('STORE');
  const [savingReview, setSavingReview] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/account/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setPhone(profile.phone_number ?? '');
    }
  }, [profile]);

  const loadAll = async () => {
    if (!token) return;
    setLoadingData(true);
    setError(null);
    try {
      const [claimResponse, reviewResponse, consentResponse, storeResponse, channelResponse] =
        await Promise.all([
          visitorApi.claims(token),
          visitorApi.reviews(token),
          visitorApi.consents(token),
          visitorApi.stores(),
          visitorApi.channels(),
        ]);
      setClaims(claimResponse.data);
      setReviews(reviewResponse.data);
      setConsents(consentResponse.data);
      setStores(storeResponse.data);
      setChannels(channelResponse.data);
    } catch (err) {
      if (err instanceof VisitorApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat akun.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (token) void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!claimStore) {
      setProducts([]);
      setClaimProduct('');
      return;
    }
    const store = stores.find((item) => item.store_id === claimStore);
    if (!store) return;
    visitorApi
      .products(store.slug)
      .then((response) => setProducts(response.data))
      .catch(() => setProducts([]));
  }, [claimStore, stores]);

  const latestConsents = useMemo(() => {
    const map = new Map<string, ConsentRow>();
    for (const consent of consents) {
      if (!map.has(consent.channel)) map.set(consent.channel, consent);
    }
    return map;
  }, [consents]);

  const uploadProof = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !token) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran bukti maksimal 5 MB.');
      return;
    }
    setUploadingProof(true);
    setError(null);
    try {
      const result = await visitorApi.uploadProof(token, file);
      setProofUrl(result.url);
      setMessage('Bukti berhasil diunggah.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah bukti.');
    } finally {
      setUploadingProof(false);
    }
  };

  const submitClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    if (!orderRef.trim() && !proofUrl) {
      setError('Isi nomor pesanan atau unggah bukti pembelian.');
      return;
    }
    setSubmittingClaim(true);
    setError(null);
    setMessage(null);
    try {
      await visitorApi.createClaim(token, {
        storeId: claimStore,
        productId: claimProduct || null,
        channelId: claimChannel,
        externalOrderRef: orderRef.trim() || null,
        proofReference: proofUrl || null,
      });
      setOrderRef('');
      setProofUrl('');
      setClaimProduct('');
      setMessage('Klaim pembelian dikirim. Menunggu verifikasi admin.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim klaim.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const openReview = (claim: ClaimRow) => {
    setReviewClaim(claim);
    setRating(5);
    setReviewText('');
    setReviewTarget(claim.product_id ? 'PRODUCT' : 'STORE');
    setError(null);
  };

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !reviewClaim) return;
    setSavingReview(true);
    setError(null);
    try {
      await visitorApi.createReview(token, {
        verificationId: reviewClaim.verification_id,
        rating,
        reviewText: reviewText.trim() || undefined,
        target: reviewTarget,
      });
      setReviewClaim(null);
      setMessage('Ulasan dikirim dan menunggu moderasi admin.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setSavingReview(false);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSavingProfile(true);
    setError(null);
    try {
      const updated = await visitorApi.updateProfile(token, {
        fullName: fullName.trim(),
        phoneNumber: phone.trim() || null,
      });
      setProfile(updated);
      setMessage('Profil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleConsent = async (channel: string, current: string | undefined) => {
    if (!token) return;
    setError(null);
    try {
      await visitorApi.setConsent(
        token,
        channel,
        current === 'GRANTED' ? 'REVOKED' : 'GRANTED',
      );
      const response = await visitorApi.consents(token);
      setConsents(response.data);
      setMessage('Preferensi consent diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui consent.');
    }
  };

  const eligibleClaims = claims.filter(
    (claim) => claim.verification_status === 'VERIFIED' && !claim.review_id,
  );

  if (loading || !user) {
    return (
      <div className="account-loading">
        <span className="spinner-dot" /> Memuat akun…
      </div>
    );
  }

  return (
    <div className="container account-page">
      <header className="account-header">
        <div className="account-identity">
          <span className="account-avatar">
            {(user.fullName ?? user.email)
              .split(/[\s@._-]+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0]!.toUpperCase())
              .join('')}
          </span>
          <div>
            <span className="eyebrow">Akun pengunjung</span>
            <h1>{user.fullName ?? user.email}</h1>
            <p>{user.email}</p>
          </div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
          <LogOut size={15} /> Keluar
        </button>
      </header>

      <nav className="account-tabs main" aria-label="Menu akun">
        <button
          type="button"
          className={`account-tab ${tab === 'claims' ? 'active' : ''}`}
          onClick={() => setTab('claims')}
        >
          <ClipboardCheck size={16} /> Klaim pembelian
        </button>
        <button
          type="button"
          className={`account-tab ${tab === 'reviews' ? 'active' : ''}`}
          onClick={() => setTab('reviews')}
        >
          <MessageSquare size={16} /> Ulasan saya
        </button>
        <button
          type="button"
          className={`account-tab ${tab === 'profile' ? 'active' : ''}`}
          onClick={() => setTab('profile')}
        >
          <UserRound size={16} /> Profil & consent
        </button>
      </nav>

      {message ? <div className="account-success">{message}</div> : null}
      {error ? <div className="account-error">{error}</div> : null}

      {tab === 'claims' ? (
        <div className="account-grid">
          <section className="account-panel">
            <div className="account-panel-head">
              <h2>Ajukan klaim pembelian</h2>
              <p>Klaim akan diverifikasi admin sebelum bisa diulas.</p>
            </div>
            <form className="account-form" onSubmit={submitClaim}>
              <label className="field">
                <span>Toko</span>
                <select
                  className="select"
                  required
                  aria-label="Toko klaim"
                  value={claimStore}
                  onChange={(event) => setClaimStore(event.target.value)}
                >
                  <option value="">Pilih toko</option>
                  {stores.map((store) => (
                    <option key={store.store_id} value={store.store_id}>
                      {store.store_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Produk (opsional)</span>
                <select
                  className="select"
                  aria-label="Produk klaim"
                  value={claimProduct}
                  onChange={(event) => setClaimProduct(event.target.value)}
                  disabled={!claimStore}
                >
                  <option value="">Level toko</option>
                  {products.map((product) => (
                    <option key={product.product_id} value={product.product_id}>
                      {product.product_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Kanal pembelian</span>
                <select
                  className="select"
                  required
                  aria-label="Kanal klaim"
                  value={claimChannel}
                  onChange={(event) => setClaimChannel(event.target.value)}
                >
                  <option value="">Pilih kanal</option>
                  {channels.map((channel) => (
                    <option key={channel.channel_id} value={channel.channel_id}>
                      {channel.channel_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Nomor pesanan / referensi</span>
                <input
                  type="text"
                  value={orderRef}
                  onChange={(event) => setOrderRef(event.target.value)}
                  placeholder="Contoh: SHP-2026-000123"
                />
              </label>

              <div className="field">
                <span>Bukti pembelian</span>
                <div className="proof-upload">
                  <label className="btn btn-ghost btn-sm upload-button">
                    <Upload size={15} />
                    {uploadingProof ? 'Mengunggah…' : 'Unggah gambar'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={uploadProof}
                      disabled={uploadingProof}
                    />
                  </label>
                  {proofUrl ? (
                    <span className="proof-ok">
                      <CheckCircle2 size={14} /> Bukti terunggah
                    </span>
                  ) : (
                    <span className="muted">JPEG/PNG/WebP maks 5 MB</span>
                  )}
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={submittingClaim}>
                {submittingClaim ? 'Mengirim…' : 'Kirim klaim'}
              </button>
            </form>
          </section>

          <section className="account-panel">
            <div className="account-panel-head">
              <h2>Riwayat klaim</h2>
              <p>{claims.length} klaim terdaftar.</p>
            </div>
            {loadingData ? (
              <p className="muted">Memuat klaim…</p>
            ) : claims.length === 0 ? (
              <div className="account-empty">
                <Package size={28} />
                <strong>Belum ada klaim</strong>
                <span>Ajukan klaim setelah berbelanja di toko.</span>
              </div>
            ) : (
              <ul className="claim-list">
                {claims.map((claim) => (
                  <li key={claim.verification_id} className="claim-item">
                    <div className="claim-item-head">
                      <strong>{claim.store_name}</strong>
                      {statusBadge(claim.verification_status)}
                    </div>
                    <span className="muted">
                      {claim.product_name ?? 'Level toko'} · {claim.channel_name}
                    </span>
                    <span className="claim-ref">
                      {claim.external_order_ref ?? 'Tanpa referensi'}
                    </span>
                    <div className="claim-item-foot">
                      <span className="muted">
                        {new Date(claim.created_at).toLocaleDateString('id-ID')}
                      </span>
                      {claim.verification_status === 'VERIFIED' && !claim.review_id ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openReview(claim)}
                        >
                          <Star size={14} /> Tulis ulasan
                        </button>
                      ) : null}
                      {claim.review_id ? (
                        <span className="muted">Sudah diulas</span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'reviews' ? (
        <section className="account-panel">
          <div className="account-panel-head">
            <h2>Ulasan saya</h2>
            <p>{reviews.length} ulasan. Ulasan tampil setelah disetujui admin.</p>
          </div>

          {eligibleClaims.length > 0 ? (
            <div className="review-eligible">
              <ShieldCheck size={18} />
              <span>
                {eligibleClaims.length} pembelian terverifikasi siap diulas.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openReview(eligibleClaims[0]!)}
              >
                Tulis sekarang
              </button>
            </div>
          ) : null}

          {loadingData ? (
            <p className="muted">Memuat ulasan…</p>
          ) : reviews.length === 0 ? (
            <div className="account-empty">
              <MessageSquare size={28} />
              <strong>Belum ada ulasan</strong>
              <span>Klaim pembelian yang sudah terverifikasi bisa diulas.</span>
            </div>
          ) : (
            <ul className="my-review-list">
              {reviews.map((review) => (
                <li key={review.review_id} className="my-review">
                  <div className="my-review-head">
                    <strong>{review.product_name ?? review.store_name}</strong>
                    {statusBadge(review.moderation_status)}
                  </div>
                  <div className="stars">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        size={14}
                        fill={value <= review.rating ? 'currentColor' : 'none'}
                        className={value <= review.rating ? 'on' : 'off'}
                      />
                    ))}
                  </div>
                  <p>{review.review_text ?? 'Tanpa teks.'}</p>
                  <span className="muted">
                    {new Date(review.created_at).toLocaleDateString('id-ID')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'profile' ? (
        <div className="account-grid">
          <section className="account-panel">
            <div className="account-panel-head">
              <h2>Profil</h2>
              <p>Nomor telepon tidak otomatis menjadi consent pemasaran.</p>
            </div>
            <form className="account-form" onSubmit={saveProfile}>
              <label className="field">
                <span>Nama lengkap</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Nomor WhatsApp</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+6281234567890"
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Menyimpan…' : 'Simpan profil'}
              </button>
            </form>
          </section>

          <section className="account-panel">
            <div className="account-panel-head">
              <h2>Consent pemasaran</h2>
              <p>Atur izin per channel. Dapat dicabut kapan saja.</p>
            </div>
            <ul className="consent-list">
              {(['WHATSAPP', 'EMAIL', 'SMS'] as const).map((channel) => {
                const current = latestConsents.get(channel);
                const granted = current?.consent_status === 'GRANTED';
                return (
                  <li key={channel} className="consent-item">
                    <span className={`consent-icon ${granted ? 'on' : ''}`}>
                      <BellRing size={17} />
                    </span>
                    <div>
                      <strong>{channel}</strong>
                      <span className="muted">
                        {granted ? 'Diizinkan' : 'Belum/tidak diizinkan'}
                        {current?.consented_at
                          ? ` · ${new Date(current.consented_at).toLocaleDateString('id-ID')}`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${granted ? 'btn-ghost' : 'btn-outline'}`}
                      onClick={() => void toggleConsent(channel, current?.consent_status)}
                    >
                      {granted ? 'Cabut' : 'Izinkan'}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="hint-text">
              Riwayat consent disimpan sebagai audit; perubahan baru tidak menghapus histori.
            </p>
          </section>
        </div>
      ) : null}

      {reviewClaim ? (
        <div className="review-modal-overlay" role="presentation">
          <div className="review-modal" role="dialog" aria-modal="true" aria-label="Tulis ulasan">
            <h2>Tulis ulasan</h2>
            <p className="muted">
              {reviewClaim.product_name ?? reviewClaim.store_name} · {reviewClaim.store_name}
            </p>
            <form className="account-form" onSubmit={submitReview}>
              {reviewClaim.product_id ? (
                <label className="field">
                  <span>Ulasan untuk</span>
                  <select
                    className="select"
                    aria-label="Target ulasan"
                    value={reviewTarget}
                    onChange={(event) => setReviewTarget(event.target.value as Target)}
                  >
                    <option value="PRODUCT">Produk</option>
                    <option value="STORE">Toko</option>
                  </select>
                </label>
              ) : null}
              <label className="field">
                <span>Rating</span>
                <select
                  className="select"
                  aria-label="Rating ulasan"
                  value={rating}
                  onChange={(event) => setRating(Number(event.target.value))}
                >
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>
                      {value} bintang
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Ulasan</span>
                <textarea
                  rows={4}
                  aria-label="Teks ulasan"
                  value={reviewText}
                  onChange={(event) => setReviewText(event.target.value)}
                  placeholder="Ceritakan pengalaman Anda"
                />
              </label>
              <div className="review-modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setReviewClaim(null)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingReview}>
                  {savingReview ? 'Mengirim…' : 'Kirim ulasan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
