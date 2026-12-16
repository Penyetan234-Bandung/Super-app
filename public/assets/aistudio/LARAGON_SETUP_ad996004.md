# Panduan Menjalankan Penyetan 234 — Super App di Laragon (PHP 8 + MySQL + phpMyAdmin)

## 1. Struktur Folder Proyek
```
penyetan234/
├── api/
│   ├── .htaccess
│   ├── auth.php
│   ├── accounts.php
│   ├── workspace.php
│   ├── config/
│   │   └── database.php
│   ├── lib/
│   │   ├── auth.php
│   │   └── http.php
│   └── pimpinan/
│       └── payroll.php
├── database.sql
├── src/
├── server.ts            (server preview Node/Express)
├── package.json
└── vite.config.ts
```

## 2. Impor Database MySQL di phpMyAdmin
1. Pastikan **Apache** dan **MySQL** di Laragon sedang berjalan (**Start All**).
2. Buka `http://localhost/phpmyadmin` dan login (`root`, password kosong).
3. Klik tab **Import** -> pilih file `database.sql` -> klik **Import**.
4. Database `penyetan234_db` beserta seluruh tabel dan data awal akan otomatis terbuat.

## 3. Menaruh Proyek di Laragon & Build Frontend
1. Salin folder proyek ke `C:\laragon\www\penyetan234\`.
2. Jalankan perintah berikut di Terminal Laragon (inside `C:\laragon\www\penyetan234`):
   ```bash
   npm install
   npm run build
   ```
3. Salin isi folder `dist/` ke root folder `C:\laragon\www\penyetan234\` (atau atur Document Root virtual host `penyetan234.test` ke `C:\laragon\www\penyetan234\dist` dengan alias `/api` ke folder `api/`).
   - Cara paling praktis di Laragon: taruh isi `dist/` langsung di `C:\laragon\www\penyetan234\` berdampingan dengan folder `api/`, lalu akses `http://localhost/penyetan234/` atau `http://penyetan234.test/`.
4. Saat development (`npm run dev` Vite) terhadap Apache PHP Laragon:
   Set environment `LARAGON_API_URL=http://localhost/penyetan234` sebelum menjalankan `npx vite`, sehingga `/api/*` otomatis diteruskan ke PHP Laragon.

## 4. Akun Bawaan Login Pertama Kali
- **Admin:** `admin@penyetan234.local` / `password123`
- **Pimpinan:** `pimpinan@penyetan234.local` / `password123`
- **Operator:** `operator@penyetan234.local` / `password123`

Segera ubah password bawaan melalui menu **Akun Terpilih** setelah login sebagai Admin.
