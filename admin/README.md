# DIGIXNUSA Admin & Merchant Console

![Dashboard admin](../docs/screenshots/admin-dashboard.png)

Aplikasi web untuk admin dan merchant mengelola katalog DIGIXNUSA v1.2.
Lihat galeri lengkap: [`docs/SCREENSHOTS.md`](../docs/SCREENSHOTS.md).

- **Stack**: React 19 + TypeScript + Vite + React Router
- **Styling**: CSS murni (design system ringan, responsive)
- **API**: `api/` (Fastify) — JWT bearer
- **Ikon**: lucide-react

## Menjalankan

```powershell
# 1. Database + seed
.\scripts\setup.ps1 -PgPassword isur123

# 2. Jalankan semua service (API + admin + web)
.\scripts\dev-all.ps1

# atau manual
cd api; npm run dev     # http://localhost:3000
cd admin; npm run dev   # http://localhost:5173
```

Akun demo:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@digixnusa.id` | `Admin#12345` |
| Merchant | `merchant@digixnusa.id` | `Merchant#12345` |

Login otomatis mengarahkan ke dashboard sesuai role:

- Admin → `/dashboard`
- Merchant → `/merchant`

## Halaman Admin

| Route | Fungsi |
|---|---|
| `/dashboard` | Statistik pengguna, toko, produk, pasar, merchant, ulasan, langganan |
| `/stores` | Semua toko, filter status/pencarian, ubah status publikasi |
| `/users` | Pengguna, filter role/status, tambah akun, ubah status |
| `/merchants` | Profil merchant, status verifikasi, tambah merchant |
| `/markets` | Direktori pasar aktif |
| `/reviews` | Moderasi ulasan: setujui/tolak, catatan moderasi |
| `/verifications` | Verifikasi pembelian: periksa bukti, VERIFIED/REJECTED |
| `/subscriptions` | Langganan katalog & internet, ubah status, terbitkan invoice |
| `/invoices` | Invoice katalog & internet, tandai lunas / void |
| `/notifications` | Outbox email/WhatsApp, status kirim, retry yang gagal |

## Halaman Merchant

| Route | Fungsi |
|---|---|
| `/merchant` | Ringkasan toko, jumlah produk, produk terbaru |
| `/merchant/stores` | Daftar toko tempat merchant aktif |
| `/merchant/stores/:id` | Edit profil toko, kelola kanal pemesanan, daftar produk |
| `/merchant/products` | Daftar produk, filter toko/status, buat produk baru |
| `/merchant/products/:id` | Edit produk, gambar, harga, riwayat harga, arsip |

### Upload gambar

- Merchant dapat mengunggah gambar dari perangkat (JPEG/PNG/WebP, maks 5 MB)
  saat mengedit produk, atau mengunggah logo toko.
- File disimpan di `UPLOAD_DIR` API (default `api/uploads`) dan disajikan pada
  `PUBLIC_API_URL/uploads/...`.
- URL eksternal tetap didukung untuk gambar yang sudah di CDN.
- Format divalidasi dari magic bytes, bukan hanya ekstensi.

### Kanal pemesanan (merchant)

- **WhatsApp langsung** (`DIRECT_TO_STORE`): nomor tujuan + kode flow bot.
- **Jastip** (`OPERATOR_JASTIP`): pilih operator + nomor tujuan.
- **Marketplace**: URL eksternal (Shopee, Tokopedia, MARKETARA).
- Kanal dapat diaktifkan/nonaktifkan tanpa menghapus riwayat klik.

### Harga

- Tipe: `RETAIL`, `WHOLESALE`, `PROMO`, `SPECIAL`.
- Satu harga aktif per tipe (ditegakkan database).
- Setiap perubahan otomatis masuk `product_price_history` (append-only).
- Minimal satu harga **RETAIL** agar produk tampil di katalog publik.

## Proteksi & scope

- Semua route selain `/login` membutuhkan sesi.
- Token divalidasi ke `GET /auth/me` saat aplikasi dibuka.
- Admin dan merchant memakai login yang sama; menu difilter berdasarkan role.
- Merchant hanya dapat mengubah toko tempat ia terdaftar aktif
  (`store_merchants.end_at IS NULL`) — ditegakkan kembali oleh API.
- Merchant yang membuka route admin otomatis diarahkan ke `/merchant`.
- Respons 401 otomatis mengakhiri sesi.

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server (port 5173) |
| `npm run build` | Type check + build ke `dist/` |
| `npm run preview` | Preview hasil build |
| `npm run typecheck` | Type check |

## Konfigurasi produksi

```powershell
npm run build
```

Sajikan isi `admin/dist/` melalui static hosting (Nginx, Caddy, Vercel, objek
storage, dsb). Jika API berada di origin berbeda, set saat build:

```powershell
$env:VITE_API_ORIGIN = 'https://api.digixnusa.id'
npm run build
```

Lalu izinkan origin frontend di `CORS_ORIGIN` milik API.

## Catatan

- Gambar produk disimpan sebagai URL. Upload file ke object storage belum
  termasuk; gunakan URL CDN sementara.
- Harga dan kanal yang dinonaktifkan tidak dihapus, sehingga audit tetap utuh.
- Ganti akun demo dan `JWT_SECRET` sebelum produksi.
