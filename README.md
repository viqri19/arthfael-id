# ARTHFAEL.ID — Company Profile Website

Website company profile untuk **PT Arthfael Creative Media**, lengkap dengan panel admin untuk mengelola konten.

## Teknologi

- **Node.js** (>= 22.5) — tanpa framework tambahan, memakai HTTP server bawaan.
- **SQLite** melalui modul bawaan `node:sqlite` (tanpa dependensi eksternal, tanpa `npm install`).
- Front-end: HTML, CSS, dan JavaScript murni.

## Menjalankan

```bash
npm start
```

Buka:

- Website: <http://localhost:3000>
- Panel admin: <http://localhost:3000/admin>

Mode pengembangan (auto-reload saat file server berubah):

```bash
npm run dev
```

Ganti port bila perlu:

```bash
# Windows PowerShell
$env:PORT=8080; npm start
```

## Login Admin (awal)

- **Username:** `admin`
- **Password:** `arthfael2026`

> ⚠️ Segera ganti password default. Password dapat diatur saat pertama kali database dibuat lewat variabel lingkungan `ADMIN_PASSWORD`. Jika database sudah ada, ubah langsung melalui skrip atau buat ulang database (lihat bawah).

## Struktur Proyek

```
website/
├─ src/
│  ├─ db.js          # skema + seed database (SQLite)
│  └─ server.js      # HTTP server, API, sesi admin, upload
├─ public/
│  ├─ index.html     # halaman publik
│  ├─ admin.html     # panel admin
│  ├─ assets/
│  │  ├─ css/        # styles.css (publik), admin.css
│  │  ├─ js/         # main.js (publik), admin.js
│  │  └─ img/        # logo.svg
│  └─ uploads/       # gambar unggahan & foto tim
├─ data/
│  └─ arthfael.db    # database (dibuat otomatis)
└─ package.json
```

## Fitur

**Website publik**
- Beranda (hero, statistik, marquee klien)
- Layanan (Visual Art, Konten Kreator, Visual Ads, IT Solution)
- Solusi unggulan: aplikasi manajemen wisata (ticketing, POS, reservasi online, manajemen keuangan)
- Portofolio dengan filter kategori
- Tentang (visi & misi)
- Tim
- Testimoni (ditandai sebagai contoh/draf)
- Kontak + formulir pesan (tersimpan ke database)

**Panel admin** (`/admin`)
- Dashboard ringkasan
- Pengaturan situs & perusahaan (nama, tagline, hero, tentang, visi, misi, kontak)
- CRUD: Layanan, Portofolio, Tim, Testimoni, Klien
- Unggah gambar (JPG/PNG/WEBP, maks 5MB)
- Kotak masuk pesan dari formulir kontak

## Keamanan

- Sesi admin memakai cookie `HttpOnly`, `SameSite=Strict`, ditandatangani HMAC.
- Password di-hash dengan `scrypt` (salt acak).
- Rate limit percobaan login.
- Pemeriksaan Origin untuk permintaan yang mengubah data.
- Content-Security-Policy dan header keamanan dasar.
- Validasi tipe file pada unggahan.

Untuk produksi, jalankan di balik HTTPS (reverse proxy) agar cookie ditandai `Secure`, dan atur `SESSION_SECRET` melalui variabel lingkungan.

## Reset Database

Hentikan server, hapus `data/arthfael.db`, lalu jalankan ulang — data awal (seed) akan dibuat kembali.

## Catatan Konten

- Nama **"Vodjo"** tidak ditampilkan; proses dikreditkan ke tim Arthfael.
- Aplikasi sekolah belum ditampilkan (baru satu sekolah).
- Testimoni ditandai sebagai **contoh** hingga ada kutipan yang disetujui klien.
