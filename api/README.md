# DIGIXNUSA API (v1.2)

Backend MVP di atas schema `database/` v1.2.

- **Runtime**: Node.js 22+ (diuji di Node 24)
- **Framework**: Fastify 5 + TypeScript
- **Database**: PostgreSQL 19 + PostGIS 3.7 via `pg` (SQL langsung)
- **Auth**: JWT (HS256), password diverifikasi dengan `pgcrypto` (`crypt`)
- **Validasi**: Zod
- **Dokumentasi**: Swagger UI di `/docs`

## Menjalankan

```powershell
# 1. Siapkan database (dari root repo)
.\scripts\setup.ps1 -PgPassword isur123 -Reset

# 2. Konfigurasi API
cd api
Copy-Item .env.example .env
# sesuaikan DATABASE_URL dan JWT_SECRET

# 3. Install & jalankan
npm install
npm run dev          # http://localhost:3000
```

Cek kesehatan:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Swagger UI: <http://localhost:3000/docs>

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Watch mode (`tsx`) |
| `npm run build` | Compile ke `dist/` |
| `npm start` | Jalankan hasil build |
| `npm run typecheck` | Type check tanpa emit |
| `npm test` | Integration test (butuh DB ter-seed) |

## Autentikasi

```http
POST /auth/login
Content-Type: application/json

{ "email": "merchant@digixnusa.id", "password": "Merchant#12345" }
```

Response berisi `token`. Kirim pada request berikutnya:

```http
Authorization: Bearer <token>
```

Akun demo dari seed:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@digixnusa.id` | `Admin#12345` |
| Merchant | `merchant@digixnusa.id` | `Merchant#12345` |
| Visitor | `visitor@digixnusa.id` | `Visitor#12345` |

## Endpoint

### Auth

| Method | Path | Akses |
|---|---|---|
| POST | `/auth/login` | publik |
| POST | `/auth/register` | publik (visitor) |
| GET | `/auth/me` | login |

### Katalog publik (`/api/v1`)

| Method | Path | Keterangan |
|---|---|---|
| GET | `/catalog/categories` | kategori aktif |
| GET | `/catalog/markets` | daftar market + jumlah toko |
| GET | `/catalog/markets/:slug` | market + lantai + versi peta |
| GET | `/catalog/markets/:slug/map?floorId=` | unit kios + polygon GeoJSON |
| GET | `/catalog/stores?q=&marketId=&page=&limit=` | pencarian toko |
| GET | `/catalog/stores/:slug` | detail toko + kanal pemesanan + `redirectUrl` |
| GET | `/catalog/products?q=&storeSlug=&categoryId=&marketId=&page=&limit=` | pencarian produk |
| GET | `/catalog/products/:productId` | detail produk + gambar + harga + rating |

Contoh:

```powershell
Invoke-RestMethod 'http://localhost:3000/api/v1/catalog/products?q=nasi&limit=10'
Invoke-RestMethod 'http://localhost:3000/api/v1/catalog/markets/pasar-digital-nusantara/map'
```

### Merchant (`/api/v1`, role `MERCHANT`/`ADMIN`)

Hanya toko tempat user menjadi merchant aktif (`store_merchants.end_at IS NULL`).
Admin dapat mengakses semua toko.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/merchant/stores` | toko yang dikelola |
| GET | `/merchant/stores/:storeId` | detail + kanal |
| GET | `/merchant/channels` | master channel aktif |
| GET | `/merchant/operators` | operator Jastip aktif |
| PATCH | `/merchant/stores/:storeId` | ubah nama/deskripsi/logo/status |
| GET | `/merchant/stores/:storeId/ordering-channels` | daftar kanal |
| POST | `/merchant/stores/:storeId/ordering-channels` | tambah kanal |
| PATCH | `/merchant/ordering-channels/:storeChannelId` | ubah kanal |
| DELETE | `/merchant/ordering-channels/:storeChannelId` | nonaktifkan kanal |
| GET | `/merchant/products` | produk toko yang dikelola |
| POST | `/merchant/products` | buat produk (+ harga opsional) |
| GET | `/merchant/products/:productId` | detail produk |
| PATCH | `/merchant/products/:productId` | ubah produk |
| DELETE | `/merchant/products/:productId` | arsipkan produk |
| POST | `/merchant/products/:productId/images` | tambah gambar |
| DELETE | `/merchant/products/:productId/images/:imageId` | hapus gambar |
| POST | `/merchant/uploads` | upload gambar (multipart field `file`, maks 5 MB) |
| GET | `/merchant/products/:productId/prices` | semua harga |
| POST | `/merchant/products/:productId/prices` | tambah harga |
| PATCH | `/merchant/prices/:priceId` | ubah harga (tercatat di history) |
| DELETE | `/merchant/prices/:priceId` | nonaktifkan harga |
| GET | `/merchant/products/:productId/price-history` | audit perubahan harga |

Contoh membuat produk:

```powershell
$token = (Invoke-RestMethod http://localhost:3000/auth/login -Method Post `
  -ContentType application/json `
  -Body '{"email":"merchant@digixnusa.id","password":"Merchant#12345"}').token

Invoke-RestMethod http://localhost:3000/api/v1/merchant/products -Method Post `
  -Headers @{ Authorization = "Bearer $token" } -ContentType application/json -Body @'
{
  "storeId": "<store-uuid>",
  "productName": "Nasi Goreng Spesial",
  "sku": "NGS-001",
  "unit": "porsi",
  "status": "ACTIVE",
  "prices": [
    { "priceType": "RETAIL", "amount": 25000 },
    { "priceType": "PROMO", "amount": 22000 }
  ]
}
'@
```

### Visitor (`/api/v1`, role `VISITOR`/`ADMIN`)

| Method | Path | Keterangan |
|---|---|---|
| GET | `/visitor/profile` | profil + nomor telepon |
| PATCH | `/visitor/profile` | ubah nama/telepon |
| GET | `/visitor/consents` | riwayat consent per channel |
| POST | `/visitor/consents` | catat consent GRANTED/REVOKED |
| GET | `/visitor/purchase-verifications` | klaim pembelian milik user |
| POST | `/visitor/purchase-verifications` | ajukan klaim + bukti |
| GET | `/visitor/reviews` | ulasan yang ditulis |
| POST | `/visitor/reviews` | tulis ulasan dari klaim VERIFIED |
| POST | `/visitor/uploads` | upload bukti pembelian (multipart) |

### Admin (`/api/v1`, role `ADMIN`)
| Method | Path | Keterangan |
|---|---|---|
| GET | `/admin/users?role=&status=&q=` | daftar user |
| POST | `/admin/users` | buat user |
| PATCH | `/admin/users/:userId/status` | ubah status user |
| GET | `/admin/merchants` | daftar merchant |
| POST | `/admin/merchants` | buat profil merchant |
| GET | `/admin/stores?status=&q=` | daftar toko + status langganan |
| POST | `/admin/stores` | buat toko (+ assign merchant) |
| PATCH | `/admin/stores/:storeId/status` | ubah status toko |
| GET | `/admin/reviews?status=&q=` | daftar ulasan untuk moderasi |
| PATCH | `/admin/reviews/:reviewId/moderate` | setujui/tolak ulasan + catatan |
| GET | `/admin/purchase-verifications?status=&q=` | daftar bukti pembelian |
| PATCH | `/admin/purchase-verifications/:verificationId` | VERIFIED / REJECTED |
| GET | `/admin/catalog-subscriptions?status=&q=` | langganan katalog |
| PATCH | `/admin/catalog-subscriptions/:id` | ubah status langganan |
| POST | `/admin/catalog-subscriptions/:id/invoices` | terbitkan invoice katalog |
| GET | `/admin/internet-subscriptions?status=&q=` | langganan internet |
| PATCH | `/admin/internet-subscriptions/:id` | ubah status langganan |
| POST | `/admin/internet-subscriptions/:id/invoices` | terbitkan invoice internet |
| GET | `/admin/catalog-invoices?status=&q=` | invoice katalog |
| PATCH | `/admin/catalog-invoices/:invoiceId` | ubah status invoice |
| GET | `/admin/internet-invoices?status=&q=` | invoice internet |
| PATCH | `/admin/internet-invoices/:invoiceId` | ubah status invoice |
| GET | `/admin/notifications?status=&q=` | outbox notifikasi |
| POST | `/admin/notifications/:notificationId/retry` | antrekan ulang notifikasi gagal |

## Format response

Sukses:

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 0 } }
```

Error:

```json
{
  "error": "VALIDATION_ERROR",
  "message": "Invalid request payload",
  "details": []
}
```

Pemetaan error database:

| SQLSTATE | HTTP | Arti |
|---|---|---|
| `23505` | 409 | unique violation (mis. SKU, harga aktif ganda) |
| `23503` | 409 | FK violation |
| `23514`, `23502`, `P0001` | 422 | aturan bisnis database / trigger |
| `401` | 401 | token tidak valid |
| `403` | 403 | role / akses toko tidak sesuai |

## Notification worker

Email/WhatsApp dikirim asynchronous lewat tabel `notification_outbox`.

```powershell
# development
cd api
npm run worker:dev

# production (setelah build)
npm run worker:notifications
```

Provider bersifat opsional:

| Env | Fungsi |
|---|---|
| `RESEND_API_KEY` | kirim email via Resend |
| `EMAIL_FROM` | alamat pengirim |
| `WHATSAPP_API_URL` | endpoint pengiriman WhatsApp |
| `WHATSAPP_TOKEN` | bearer token endpoint WhatsApp |
| `NOTIFICATION_POLL_MS` | interval polling (default 5000) |

Tanpa kredensial, worker mencatat pesan ke log dan menandainya `SENT`
(berguna untuk development). Retry otomatis hingga 5 kali dengan backoff.

## Catatan

- Semua query memakai parameter binding (`$1`, `$2`, ...).
- Password tidak pernah dikembalikan API.
- Harga berubah → `product_price_history` otomatis terisi (trigger database).
- `SET LOCAL app.user_id = '<uuid>'` belum diisi otomatis; untuk audit `changed_by`
  dapat ditambahkan pada layer koneksi jika diperlukan.
- Ganti `JWT_SECRET`, akun demo, dan gunakan role PostgreSQL khusus aplikasi
  sebelum produksi.
