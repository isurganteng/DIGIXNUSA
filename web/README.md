# DIGIXNUSA Public Catalog

![Beranda katalog publik](../docs/screenshots/public-home.png)

Website katalog publik DIGIXNUSA v1.2. Pengunjung dapat mencari produk dan
toko, melihat harga, membuka denah kios, lalu diarahkan ke WhatsApp toko atau
operator Jastip.

Lihat galeri lengkap: [`docs/SCREENSHOTS.md`](../docs/SCREENSHOTS.md).

- **Stack**: Next.js 16 (App Router) + React 19 + TypeScript
- **Data**: API Fastify (`api/`) — server-side fetch, tanpa akses DB langsung
- **SEO**: metadata per halaman (produk/toko/pasar), Open Graph, sitemap-ready

## Menjalankan

Cara cepat (semua service di jendela terpisah):

```powershell
.\scripts\setup.ps1 -PgPassword isur123
.\scripts\dev-all.ps1
```

Atau manual:

```powershell
# 1. Database + seed
.\scripts\setup.ps1 -PgPassword isur123

# 2. API (terminal 1)
cd api
npm run dev            # http://localhost:3000

# 3. Public catalog (terminal 2)
cd web
Copy-Item .env.example .env.local
npm install
npm run dev            # http://localhost:3001
```

Konfigurasi `.env.local`:

```env
API_URL=http://127.0.0.1:3000
SITE_URL=http://localhost:3001
```

> `.env.local` tidak di-commit. Untuk produksi, set `API_URL` ke URL API publik
> dan `SITE_URL` ke domain katalog.

## Halaman

| Route | Isi |
|---|---|
| `/` | Hero + pencarian, kategori, pasar, toko, produk terbaru, CTA merchant |
| `/products` | Pencarian + filter kategori/pasar + pagination |
| `/products/[productId]` | Detail produk: harga retail/promo/grosir, deskripsi, rating, kanal pemesanan, produk terkait |
| `/stores` | Direktori toko + filter pasar + pagination |
| `/stores/[slug]` | Profil toko: info kios, kanal pemesanan, semua produk |
| `/markets` | Direktori pasar aktif |
| `/account/login` | Login / daftar akun pengunjung |
| `/account` | Profil, consent, klaim pembelian, dan ulasan pengunjung |
| `/markets/[slug]` | Denah lantai interaktif (polygon PostGIS) + daftar unit |

Fitur denah:

- Polygon kios dirender sebagai SVG dari `ST_AsGeoJSON` (SRID 0 / kartesian).
- Warna unit: tersedia / terisi / tidak aktif.
- Klik unit untuk melihat kode, tipe, luas, dan status.

## Kanal pemesanan

Tombol pada detail produk/toko berasal dari `store_ordering_channels`:

| route_type | Tampilan |
|---|---|
| `DIRECT_TO_STORE` | “Hubungi via WhatsApp” |
| `OPERATOR_JASTIP` | “Pesan via Jastip” |
| Marketplace | “Buka Shopee/Tokopedia/MARKETARA” |

Katalog **tidak** memproses pembayaran atau pesanan. Semua transaksi terjadi di
kanal eksternal masing-masing toko.

## SEO

- Metadata per halaman (produk, toko, pasar) + canonical URL.
- Structured data JSON-LD: `Product` (harga, rating, penjual) dan `Store`
  (alamat, pasar).
- `/sitemap.xml` dinamis: beranda, katalog, toko, pasar, dan produk.
- `/robots.txt` mengizinkan katalog dan mengecualikan `/account`.
- Area akun diberi `noindex, nofollow`.

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server port 3001 |
| `npm run build` | Production build |
| `npm start` | Jalankan hasil build port 3001 |
| `npm run typecheck` | Type check |

## Deployment

```powershell
npm run build
npm start
```

Atau deploy ke Vercel/Node hosting dengan env:

- `API_URL` — URL API yang dapat diakses server katalog.
- `NEXT_PUBLIC_SITE_URL` — URL publik website.

Pastikan `CORS_ORIGIN` di API mengizinkan origin katalog bila ada request
browser langsung (saat ini seluruh data diambil server-side).

## Catatan

- Gambar produk dan logo toko dapat diunggah merchant dari dashboard
  (JPEG/PNG/WebP, maks 5 MB) dan langsung tampil di katalog. URL eksternal
  tetap didukung. Jika gambar gagal dimuat, kartu memakai placeholder inisial.
- Halaman bersifat dinamis (`force-dynamic`) supaya perubahan harga/stok dari
  dashboard langsung terlihat.

## Troubleshooting

**“Tidak dapat terhubung ke server katalog”**

Penyebab paling umum: API belum berjalan. Cek:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Jika gagal, jalankan API:

```powershell
cd api
npm run dev
```

Lalu refresh halaman web. Jika port API berbeda, set `API_URL` di
`web/.env.local` dan restart `npm run dev`.

**Perubahan `.env.local` tidak terbaca**

Next.js hanya membaca env saat server start. Hentikan lalu jalankan ulang
`npm run dev`.
