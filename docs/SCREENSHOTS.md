# Tangkapan Layar

Dokumentasi visual aplikasi DIGIXNUSA v1.2. Semua gambar diambil dari aplikasi
yang berjalan dengan data seed demo (Edge headless, viewport 1600px).

---

## 1. Login console admin & merchant

![Login console](screenshots/admin-login.png)

Satu halaman masuk untuk **admin** dan **merchant**. Setelah login, pengguna
diarahkan otomatis sesuai role: admin ke `/dashboard`, merchant ke `/merchant`.
Tombol akun demo mempercepat pengisian kredensial saat development.

---

## 2. Dashboard admin

![Dashboard admin](screenshots/admin-dashboard.png)

Ringkasan operasional: total pengguna, toko, produk, dan pasar; distribusi
status toko; antrean yang perlu perhatian (merchant, ulasan, verifikasi
pembelian, tagihan langganan); serta toko dan pengguna terbaru.

---

## 3. Dashboard merchant

![Dashboard merchant](screenshots/merchant-dashboard.png)

Merchant melihat toko yang dikelolanya, jumlah toko aktif, total produk, dan
produk terbaru. Menu merchant dibatasi pada Ringkasan, Toko saya, dan Produk.

---

## 4. Beranda katalog publik

![Beranda katalog publik](screenshots/public-home.png)

Halaman publik untuk pengunjung: hero pencarian, kategori, pasar pilihan,
toko yang bisa dikunjungi, produk terbaru, dan CTA untuk pemilik toko. Header
menyediakan akses akun pengunjung (klaim pembelian & ulasan).

---

## Cara mengambil ulang

Pastikan API, admin, dan web berjalan (lihat `scripts/dev-all.ps1`), lalu
gunakan browser pada viewport 1600×1000 dan simpan ke folder ini dengan nama
file yang sama.
