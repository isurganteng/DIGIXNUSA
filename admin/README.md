# DIGIXNUSA Admin Dashboard

Aplikasi web untuk administrator mengelola data katalog DIGIXNUSA v1.2.

- **Stack**: React 19 + TypeScript + Vite + React Router
- **Styling**: CSS murni (design system ringan, responsive)
- **API**: `api/` (Fastify) — JWT bearer
- **Ikon**: lucide-react

## Menjalankan

```powershell
# 1. Database + seed
.\scripts\setup.ps1 -PgPassword isur123

# 2. API
cd api
npm install
npm run dev            # http://localhost:3000

# 3. Admin UI (terminal lain)
cd admin
npm install
npm run dev            # http://localhost:5173
```

Vite mem-proxy `/api` dan `/auth` ke `http://127.0.0.1:3000`, jadi UI bisa
langsung memanggil API tanpa konfigurasi CORS.

Login demo:

```
admin@digixnusa.id / Admin#12345
```

## Halaman

| Halaman | Fungsi |
|---|---|
| `/login` | Login administrator (JWT disimpan di localStorage) |
| `/dashboard` | Statistik pengguna, toko, produk, pasar, merchant, ulasan, langganan; toko & pengguna terbaru |
| `/stores` | Daftar toko, filter status/pencarian, ubah status publikasi |
| `/users` | Daftar pengguna, filter role/status, tambah pengguna, ubah status |
| `/merchants` | Profil merchant, status verifikasi, tambah merchant |
| `/markets` | Direktori pasar aktif + jumlah toko |

Proteksi:
- Semua route selain `/login` membutuhkan sesi admin.
- Token divalidasi ke `GET /auth/me` saat aplikasi dibuka.
- Akun non-admin ditolak walaupun kredensial valid.
- Respons 401 otomatis mengakhiri sesi.

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server (port 5173) |
| `npm run build` | Type check + build ke `dist/` |
| `npm run preview` | Preview hasil build |
| `npm run typecheck` | Type check |

## Konfigurasi produksi

Build frontend:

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

## Catatan keamanan

- Dashboard ini hanya untuk role **ADMIN**.
- Jangan menyimpan token di tempat lain selain localStorage (atau ganti ke
  httpOnly cookie jika arsitektur memungkinkan).
- Ganti akun demo dan `JWT_SECRET` sebelum produksi.
