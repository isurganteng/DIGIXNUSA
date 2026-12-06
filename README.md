# DIGIXNUSA — Digital Catalog Platform

Database schema **v1.2** untuk platform katalog digital DIGIXNUSA: direktori pasar,
toko, produk, harga, ulasan terverifikasi, pengarahan kanal pemesanan (WhatsApp /
marketplace / Jastip), analitik kunjungan, serta langganan katalog dan internet.

Repo ini berisi **implementasi PostgreSQL + PostGIS dari 34 tabel inti v1.2**,
lengkap dengan constraint, index, trigger audit/validasi, data seed, dan test.

- DMBS: **PostgreSQL 19**
- Spasial: **PostGIS 3.7** (`GEOMETRY(POLYGON, 0)`)
- Primary key: **UUID** (`gen_random_uuid()`)
- Waktu: `TIMESTAMPTZ` (UTC), uang: `NUMERIC(18,2)`

## Tangkapan layar

![Dashboard admin](docs/screenshots/admin-dashboard.png)

Lihat galeri lengkap beserta keterangan di
[`docs/SCREENSHOTS.md`](docs/SCREENSHOTS.md) — login console, dashboard admin,
dashboard merchant, dan beranda katalog publik.

---

## Struktur repo

```
.
├─ database/
│  ├─ 00_extensions.sql              # postgis + pgcrypto
│  ├─ 01_tables.sql                  # 34 tabel inti
│  ├─ 02_constraints_indexes.sql     # unique parsial, index FK, GIST, GIN
│  ├─ 03_functions_triggers.sql      # updated_at, price history, validasi review/geom/routing
│  ├─ 04_seed.sql                    # master data + 1 dataset demo end-to-end
│  ├─ 10_migration_v1_1_to_v1_2.sql  # upgrade dari v1.1 (M01–M07)
│  ├─ 05_app_role.sql                # role PostgreSQL least-privilege
│  ├─ 20_notifications.sql           # outbox notifikasi (ops)
│  ├─ 99_verify.sql                  # verifikasi 34 tabel & object
│  └─ tests/constraint_tests.sql     # regression test aturan bisnis
├─ scripts/
│  ├─ setup.ps1                      # buat DB + apply seluruh schema + verify
│  ├─ dev-all.ps1                    # jalankan API + admin + web sekaligus
│  ├─ create-app-role.ps1            # role aplikasi (least privilege)
│  └─ test-constraints.ps1           # jalankan regression test
├─ docker-compose.yml                # db + api + admin + web
├─ DEPLOYMENT.md                     # panduan deploy, backup, checklist
├─ .github/workflows/ci.yml          # CI: schema, tests, build
├─ api/                              # backend API (Fastify + TypeScript)
│  ├─ src/
│  │  ├─ routes/                     # auth, catalog, merchant, admin
│  │  ├─ plugins/auth.ts             # decorator JWT + role guard
│  │  ├─ lib/                        # akses toko, validasi, slug
│  │  ├─ app.ts / server.ts
│  │  └─ app.test.ts
│  ├─ .env.example
│  └─ README.md                      # daftar endpoint & contoh request
├─ admin/                            # console admin & merchant (React + Vite)
│  ├─ src/
│  │  ├─ pages/                      # admin: dashboard, toko, pengguna, merchant, pasar
│  │  │  └─ merchant/                # merchant: ringkasan, toko, produk, harga, kanal
│  │  ├─ components/                 # layout, tabel, modal, toast
│  │  └─ lib/                        # API client + auth context
│  ├─ .env.example
│  └─ README.md
├─ web/                              # katalog publik (Next.js App Router)
│  ├─ src/app/                       # beranda, produk, toko, pasar + denah
│  ├─ src/components/                # header, footer, kartu, floor map
│  ├─ src/lib/                       # API client & format
│  ├─ .env.example
│  └─ README.md
└─ docs/
   ├─ DIGIXNUSA_Digital_Catalog_Technical_Database_Design_v1.1.docx
   ├─ DIGIXNUSA_Digital_Catalog_Technical_Database_Design_v1.2.docx
   ├─ DIGIXNUSA_ERD_v1_2.mmd
   └─ DIGIXNUSA_ERD_v1_2_OVERVIEW.png
```

---

## Prasyarat

1. PostgreSQL 19 terpasang dan service berjalan.
2. PostGIS 3.7 untuk PostgreSQL 19 (bundle Windows: `postgis-bundle-pg19-3.7.0x64.zip`).
3. PowerShell 5.1+ (Windows) atau `psql` di `PATH`.

> Catatan instalasi Windows: bundle PostGIS adalah overlay ke direktori PostgreSQL
> (mis. `D:\PostgreSQL\19`). Jika `libproj`/`pgcrypto` gagal load, pertahankan
> `libcurl.dll`, `libssl-3-x64.dll`, dan `libcrypto-3-x64.dll` bawaan PostgreSQL;
> PostGIS tidak membutuhkannya untuk fungsi inti.

---

## Quick start

```powershell
# 1. Dari root repo: siapkan database + seed
.\scripts\setup.ps1 -PgPassword isur123

# 2. Jalankan API + admin + web sekaligus (jendela terpisah)
.\scripts\dev-all.ps1

# Recreate database dari nol
.\scripts\setup.ps1 -PgPassword isur123 -Reset

# Jalankan regression test (rollback otomatis)
.\scripts\test-constraints.ps1 -PgPassword isur123
```

Jika `psql` tidak terdeteksi otomatis:

```powershell
.\scripts\setup.ps1 -PgBin "D:\PostgreSQL\19\bin" -PgPassword isur123
```

### Docker (produksi)

```bash
cp .env.example .env   # isi POSTGRES_PASSWORD, JWT_SECRET, SITE_URL
docker compose up -d --build
```

- API: <http://localhost:3000> (docs `/docs`)
- Admin: <http://localhost:8080>
- Katalog: <http://localhost:3001>

Panduan lengkap: [`DEPLOYMENT.md`](DEPLOYMENT.md).

Hasil akhir:

```
postgresql://postgres@localhost:5432/digixnusa
```

### Menjalankan API

```powershell
cd api
Copy-Item .env.example .env     # sesuaikan DATABASE_URL & JWT_SECRET
npm install
npm run dev                     # http://localhost:3000
```

- Swagger UI: <http://localhost:3000/docs>
- Health check: `GET /health`
- Integration test: `npm test`
- Dokumentasi endpoint lengkap: [`api/README.md`](api/README.md)

### Menjalankan dashboard admin

```powershell
cd admin
npm install
npm run dev                     # http://localhost:5173
```

Login: `admin@digixnusa.id` / `Admin#12345`

- Admin: dashboard, toko, pengguna, merchant, dan pasar
- Merchant: ringkasan, toko saya, produk, harga, gambar, kanal pemesanan
- Login merchant: `merchant@digixnusa.id` / `Merchant#12345`
- Panduan lengkap: [`admin/README.md`](admin/README.md)

### Menjalankan katalog publik

```powershell
cd web
Copy-Item .env.example .env.local
npm install
npm run dev                     # http://localhost:3001
```

- Beranda, pencarian produk/toko, detail produk, profil toko
- Denah pasar interaktif (polygon kios)
- Tombol WhatsApp / Jastip / marketplace
- Panduan lengkap: [`web/README.md`](web/README.md)

### Akun demo (WAJIB diganti sebelum produksi)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@digixnusa.id` | `Admin#12345` |
| Merchant | `merchant@digixnusa.id` | `Merchant#12345` |
| Visitor | `visitor@digixnusa.id` | `Visitor#12345` |

---

## Domain data (34 tabel)

| Domain | Tabel |
|---|---|
| Market & spatial | `markets`, `market_floors`, `market_maps`, `market_units`, `market_unit_geometries` |
| Store & merchant | `stores`, `merchants`, `store_merchants` |
| Product catalog | `product_categories`, `products`, `product_images`, `product_prices`, `product_price_history` |
| User & visitor | `users`, `visitor_profiles`, `user_auth_providers`, `marketing_consents` |
| Analytics | `catalog_visits`, `product_views`, `channel_clicks` |
| Review & purchase proof | `purchase_verifications`, `reviews`, `review_images` |
| Ordering channels | `ordering_channels`, `service_operators`, `market_service_operators`, `store_ordering_channels` |
| Catalog subscription | `service_packages`, `store_subscriptions`, `subscription_invoices` |
| Internet subscription | `internet_service_packages`, `store_internet_subscriptions`, `internet_subscription_invoices`, `store_internet_services` |

---

## API MVP

Backend di `api/` mencakup:

| Area | Endpoint |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` |
| Katalog publik | kategori, market + denah polygon, toko, produk, harga, rating |
| Pengunjung | profil, consent, klaim pembelian, upload bukti, ulasan |
| Merchant | toko, produk, gambar, harga, riwayat harga, kanal pemesanan |
| Admin | user, merchant, toko, status, statistik dashboard |

- JWT + role guard (`ADMIN`, `MERCHANT`, `VISITOR`, `OPERATOR`).
- Merchant hanya bisa mengubah toko tempat ia terdaftar aktif.
- Semua perubahan harga otomatis masuk `product_price_history`.
- Validasi input Zod; error database dipetakan ke HTTP 409/422.
- OpenAPI tersedia di `/docs`.

## Admin & merchant console

Aplikasi `admin/` (React + Vite) dipakai oleh dua role:

**Admin**
- Ringkasan statistik: pengguna, toko, produk, pasar, merchant, ulasan,
  verifikasi pembelian, serta langganan katalog dan internet.
- Manajemen toko (pencarian, filter, ubah status publikasi).
- Manajemen pengguna (filter role/status, tambah akun, ubah status).
- Manajemen merchant (verifikasi identitas, tambah profil).
- Direktori pasar aktif.
- Moderasi ulasan: setujui/tolak + catatan; hanya ulasan **VERIFIED +
  APPROVED** yang tayang.
- Verifikasi pembelian: periksa bukti/ref order, tandai VERIFIED atau REJECTED.
- Langganan katalog & internet: ubah status dan terbitkan invoice terpisah.
- Invoice: filter status, tandai lunas, atau void; total terbuka tampil di
  dashboard.
- Notifikasi: outbox email/WhatsApp dengan status, error, dan retry.

**Merchant**
- Ringkasan toko dan produk terbaru.
- Edit profil toko (nama, deskripsi, logo, status).
- Kelola produk: buat, ubah, arsipkan, gambar (upload/URL), harga, riwayat harga.
- Kelola kanal pemesanan: WhatsApp langsung, Jastip, marketplace.
- Hanya toko tempat merchant terdaftar aktif yang dapat diakses.

Login otomatis mengarahkan sesuai role. Tampilan responsive (desktop & mobile)
dan sudah diuji end-to-end dengan browser headless tanpa error console.

## Katalog publik

Aplikasi `web/` (Next.js App Router) untuk pengunjung:

- Beranda dengan pencarian, kategori, pasar, toko, dan produk terbaru.
- Pencarian produk dengan filter kategori/pasar + pagination.
- Detail produk: harga retail/promo/grosir, deskripsi, rating, produk terkait.
- Profil toko + seluruh produk dan kanal pemesanan.
- Denah pasar interaktif: polygon kios dari PostGIS, warna status unit,
  panel detail unit (kode, tipe, luas).
- Tombol redirect ke WhatsApp toko, operator Jastip, atau marketplace.
- Akun pengunjung: registrasi/login, consent pemasaran per channel,
  klaim pembelian + upload bukti, dan tulis ulasan setelah pembelian
  terverifikasi admin.
- Metadata SEO per halaman (produk, toko, pasar) + Open Graph.

---

## Aturan bisnis yang ditegakkan database

- Produk **milik satu toko**; `UNIQUE(store_id, sku)`.
- Harga hanya `RETAIL`, `WHOLESALE`, `PROMO`, `SPECIAL`; `amount >= 0`;
  `valid_to > valid_from`; **satu harga aktif per (produk, tipe)**.
- Setiap perubahan harga otomatis tercatat di `product_price_history`;
  tabel histori bersifat **append-only** (UPDATE/DELETE ditolak trigger).
- `reviews` wajib punya **tepat satu target** (`store_id` XOR `product_id`)
  dan harus mengacu ke `purchase_verifications` milik user yang sama dengan
  status **VERIFIED** serta target yang konsisten.
- Review tampil hanya jika `moderation_status = APPROVED`;
  `published_at` diisi otomatis oleh trigger.
- `OPERATOR_JASTIP` wajib `operator_id`; `DIRECT_TO_STORE` wajib tanpa operator.
  `route_type` hanya untuk channel `WHATSAPP_BOT`; nomor tujuan divalidasi E.164.
- Polygon kios harus `POLYGON`, **SRID 0** (koordinat denah kartesian), dan valid
  (`ST_IsValid`), dengan index GIST.
- Unit toko harus berada di market yang sama dengan toko.
- Produk pada verifikasi pembelian harus milik toko verifikasi.
- Invoice katalog dan internet **terpisah**; `total_amount = amount + tax_amount`;
  `store_internet_services` hanya boleh mengacu ke `store_internet_subscriptions`.

---

## WhatsApp routing

Satu nomor/bot (`WA_BOT`) dapat dipakai banyak toko dengan dua alur:

| route_type | operator_id | Contoh bot_flow_code |
|---|---|---|
| `DIRECT_TO_STORE` | NULL | `STORE_DIRECT` |
| `OPERATOR_JASTIP` | wajib | `JASTIP_OPERATOR` |

Katalog hanya melakukan redirect/deep link; tidak ada tabel order, cart,
payment, atau fulfillment pada scope v1.2.

---

## Migrasi dari v1.1

`database/10_migration_v1_1_to_v1_2.sql` menjalankan M01–M07 dan **idempoten**.
Langkah utama:

1. Aktifkan PostGIS + pgcrypto.
2. Buat tabel langganan internet & invoice-nya.
3. Buat `market_unit_geometries` (polygon per versi peta).
4. Buat `purchase_verifications` dan tambahkan kolom moderasi ke `reviews`.
5. Perbaiki relasi `store_internet_services` ke `store_internet_subscriptions`.
6. Tambahkan kolom routing WhatsApp baru.
7. Seed master channel.

Review lama v1.1 tidak punya bukti pembelian: migrasi menandainya `REJECTED`
dan `unpublished`; `verification_id` dibiarkan nullable sampai diverifikasi ulang.

---

## Verifikasi

`99_verify.sql` memastikan:

- ekstensi `postgis` & `pgcrypto` aktif,
- 34 tabel inti lengkap,
- jumlah constraint/index/trigger/function,
- kolom spasial `SRID 0 / POLYGON`,
- data seed konsisten (`price_history`, review publish, routing Jastip/Direct).

`tests/constraint_tests.sql` menguji 20 skenario negatif/positif: harga negatif,
duplikasi harga aktif, histori immutable, review tanpa verifikasi, target ganda,
routing salah, polygon self-intersect, SRID geografis, unit beda market,
invoice tidak balance, dan relasi langganan internet yang salah.

---

## Catatan implementasi

- **UUID** dipilih agar record aman dibuat lintas service/offline.
- **SRID 0** dipakai karena denah kios berbasis koordinat kartesian/pixel,
  bukan koordinat GPS. Transformasi dapat dilakukan di layer aplikasi.
- Semua waktu disimpan UTC; tampilan mengikuti timezone pengguna/market.
- `app.user_id` (opsional) dapat di-set per request
  (`SET LOCAL app.user_id = '<uuid>'`) untuk mengisi `changed_by` pada histori harga.
- Index pencarian produk memakai GIN `to_tsvector('simple', ...)`.

---

## Keamanan

- Jangan commit password database atau token GitHub.
- Ganti akun demo dan `password_hash` sebelum produksi.
- Gunakan role PostgreSQL khusus aplikasi (bukan `postgres`) dengan hak minimum.

---

Dokumen desain lengkap ada di [`docs/`](docs/).
