# Deployment & Operations

Panduan menjalankan DIGIXNUSA di server produksi.

## Opsi 1 — Docker Compose (disarankan)

Prasyarat: Docker Engine + Docker Compose v2.

```bash
cp .env.example .env
# edit .env: POSTGRES_PASSWORD, JWT_SECRET, SITE_URL, PUBLIC_API_URL
docker compose up -d --build
```

`PUBLIC_API_URL` harus URL API yang dapat diakses **browser** (mis.
`https://api.example.com`), karena dipakai untuk URL gambar hasil upload.

Service:

| Service | Port host | Keterangan |
|---|---|---|
| `db` | 5433 (opsional) | PostgreSQL 19 + PostGIS 3.7 |
| `api` | 3000 | Fastify API + `/docs` + `/uploads` |
| `admin` | 8080 | Admin & merchant console (nginx) |
| `web` | 3001 | Katalog publik (Next.js) |
| `worker` | — | Worker notifikasi email/WhatsApp |

Volume `uploads_data` menyimpan gambar produk/logo. Backup volume ini bersama
dump database.

Health:

```bash
curl http://localhost:3000/health
curl -I http://localhost:8080
curl -I http://localhost:3001
```

Pada start pertama, database kosong akan otomatis menjalankan
`00_extensions` → `04_seed`. **Init hanya berjalan sekali** saat volume masih
kosong; setelah itu gunakan migrasi manual.

### Backup & restore

```bash
# backup
docker compose exec -T db pg_dump -U postgres -Fc digixnusa > digixnusa.dump
docker run --rm -v digixnusa_uploads_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/uploads.tar.gz -C /data .

# restore (database kosong)
docker compose exec -T db pg_restore -U postgres -d digixnusa --clean < digixnusa.dump
docker run --rm -v digixnusa_uploads_data:/data -v "$PWD":/backup alpine \
  tar xzf /backup/uploads.tar.gz -C /data
```

### Reset total (hapus data)

```bash
docker compose down -v
docker compose up -d --build
```

## Opsi 2 — Tanpa Docker

### API

```bash
cd api
npm ci
npm run build
NODE_ENV=production \
DATABASE_URL='postgres://digixnusa_app:***@localhost:5432/digixnusa' \
JWT_SECRET='...' \
npm start
```

Gunakan process manager (systemd, PM2, Windows Service) dan reverse proxy TLS.

### Admin

```bash
cd admin
VITE_API_ORIGIN='https://api.example.com' npm run build
# sajikan dist/ via nginx/caddy; SPA fallback ke index.html
```

Jika disajikan satu origin dengan API, biarkan `VITE_API_ORIGIN` kosong dan
proxy `/api` + `/auth` ke API (contoh: `admin/nginx.conf`).

### Web

```bash
cd web
API_URL='https://api.example.com' SITE_URL='https://katalog.example.com' npm run build
npm start
```

Build menghasilkan output standalone di `.next/standalone` (Dockerfile sudah
memakainya).

## Role database khusus aplikasi

Jangan gunakan `postgres` untuk API produksi. Buat role least-privilege:

```powershell
.\scripts\create-app-role.ps1 -PgPassword <postgres-password> -AppPassword '<password-kuat>'
```

Lalu set:

```env
DATABASE_URL=postgres://digixnusa_app:<password-kuat>@db:5432/digixnusa
```

Role ini mendapat `SELECT/INSERT/UPDATE/DELETE` pada tabel dan sequence,
serta `spatial_ref_sys` hanya-baca.

## CI

`.github/workflows/ci.yml` menjalankan:

1. PostgreSQL 19 + PostGIS 3.7 service.
2. Apply schema + seed, `99_verify.sql`, regression constraint tests.
3. API typecheck + integration tests (JWT, katalog, merchant, admin).
4. Admin typecheck + production build.
5. Web typecheck + production build.

Semua push ke `main` dan pull request akan diverifikasi.

## Checklist sebelum go-live

- [ ] `JWT_SECRET` panjang & acak (jangan nilai default).
- [ ] `POSTGRES_PASSWORD` kuat; role aplikasi `digixnusa_app` dipakai API.
- [ ] Ganti/hapus akun demo (`admin@`, `merchant@`, `visitor@`).
- [ ] `CORS_ORIGIN` dibatasi ke domain admin/web.
- [ ] HTTPS/TLS di reverse proxy; `trustProxy` API sudah aktif.
- [ ] Backup harian `pg_dump` + uji restore.
- [ ] Monitoring `/health` dan log API.
- [ ] Rate limit API sesuai trafik (default 300/menit).
- [ ] Migrasi baru dijalankan terkontrol (`database/10_*`), bukan lewat init.
- [ ] Object storage / volume persisten untuk gambar produk sudah dibackup.
- [ ] `PUBLIC_API_URL` mengarah ke domain API yang dapat diakses browser.
- [ ] Worker notifikasi berjalan; isi `RESEND_API_KEY` / `WHATSAPP_API_URL`
      atau pahami mode log.
- [ ] Rotasi kredensial & token akses.

## Catatan migrasi

`database/10_migration_v1_1_to_v1_2.sql` idempoten untuk upgrade dari v1.1.
Jangan mengandalkan init container untuk database yang sudah berisi data;
jalankan manual:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/10_migration_v1_1_to_v1_2.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/99_verify.sql
```
