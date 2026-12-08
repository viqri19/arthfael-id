# Riset & Keputusan Proyek — Website ARTHFAEL.ID

> **Acuan tunggal (single source of truth).** Baca dokumen ini SEBELUM membuat atau mengubah halaman apa pun.
> Jika keputusan berubah, perbarui dokumen ini terlebih dahulu, baru kodenya.
> Terakhir diperbarui: 4 Desember 2026.

---

## 1. Aturan Baku Proyek (WAJIB DIIKUTI)

### 1.1 Satu file per halaman
- Setiap halaman publik = **satu file `.html`** yang berisi HTML + CSS + JavaScript-nya sendiri.
- **Dilarang** membuat `<link rel="stylesheet">` ke file CSS bersama, dan **dilarang** membuat file `.js` bersama untuk halaman publik.
- Yang boleh berada di luar file halaman: **aset** (gambar, font, favicon) dan **pustaka vendor** (`gsap.min.js`, `ScrollTrigger.min.js`).
- Konsekuensi: blok CSS dasar dan JS dasar **disalin** ke tiap halaman. Ini disengaja, bukan duplikasi yang harus "dibersihkan".

> Pelanggaran aturan inilah yang membuat `layanan.html` dan `portofolio.html` pertama tampil rusak: keduanya merujuk `/assets/css/style.css` yang **tidak pernah ada**, sehingga halaman tampil tanpa gaya.

### 1.2 Jangan mengarang konten
- Tidak boleh ada proyek, gambar, testimoni, angka, nama klien, atau tanggal yang dikarang.
- Tidak ada dashboard mock berisi angka fiktif, tidak ada bagian blog placeholder.
- Bagian tanpa data **disembunyikan**, bukan diisi contoh.
- Statistik yang tampil di halaman harus dihitung dari data admin, bukan angka yang ditulis tangan.

### 1.3 Semua konten dikelola admin
- Konten dinamis dibaca dari `/api/content`. Tidak ada teks bisnis yang hardcoded di halaman, kecuali label struktural.
- Setiap jenis konten baru yang dibutuhkan halaman **wajib** ditambahkan ke skema DB (`src/db.js`) dan ke form admin (`public/assets/js/admin.js`) pada tahap yang sama.

### 1.4 WhatsApp adalah aksi utama
- Tombol utama di semua halaman = WhatsApp, nomornya diambil dari pengaturan admin (`settings.whatsapp`), bukan hardcoded.
- Formulir kontak tetap tersedia (`POST /api/contact`).
- Jika nomor kosong, tautan diarahkan ke bagian/kontak halaman kontak — tidak boleh menghasilkan `wa.me/` rusak.

### 1.5 Verifikasi sebelum menyatakan selesai
- Perubahan apa pun wajib melewati `node tools/qa.js` dan **semua** pemeriksaan lulus.
- Jangan pernah menyatakan halaman "siap" tanpa hasil tes yang benar-benar dijalankan.

---

## 2. Identitas Visual

| Aspek | Keputusan |
|-------|-----------|
| Latar | **Hitam** `#000` |
| Teks | **Putih** `#fff`, teks sekunder `#a5a5a5` |
| Aksen | **Oranye** `#ff7425` (sekunder `#ff8e5e`) |
| Tipografi | **Inter** (300–900), dimuat dari Google Fonts |
| Logo | Logo asli ARTHFAEL (`/assets/img/logo-landscape-light.webp`) |
| Foto hero | `/assets/img/hero.webp` (2000×2000) mengisi penuh lingkaran (`object-fit:cover`) |
| Panel | `#0e0e0e` / `#151515`, garis `rgba(255,255,255,.08–.14)` |
| Easing | `cubic-bezier(.22,1,.36,1)` |
| Lebar maksimum | `1240px` |

> Keputusan lama "navy gelap + Space Grotesk" **sudah tidak berlaku**. Gaya mengacu pada referensi XPovio dengan identitas hitam/oranye di atas.

Nilai-nilai ini didefinisikan sebagai CSS custom properties di blok `:root` pada setiap halaman.

---

## 3. Kontrak Animasi

Pustaka: **GSAP + ScrollTrigger**, dimuat **lokal** dari `/assets/js/vendor/` (CSP `script-src 'self'` memblokir CDN).

| Perilaku | Aturan |
|----------|--------|
| Judul | Muncul **per kata/per karakter** saat pertama masuk viewport |
| Kartu & blok | Muncul **satu kali** saat pertama terlihat (tidak berulang saat scroll naik-turun) |
| Hero | Mengikuti scroll (zoom + geser + pudar) via `ScrollTrigger` `scrub` |
| Reduced motion | Jika `prefers-reduced-motion: reduce` → **tidak ada animasi**, semua konten langsung tampil |
| GSAP gagal dimuat | Fallback ke reveal berbasis kelas `.in`; konten tetap terlihat |
| JavaScript mati | `<noscript>` memaksa semua elemen reveal tampil |

Syarat teknis:
1. Kelas tersembunyi (`opacity:0`) hanya boleh ada jika ada jalur pembuka yang dijamin (GSAP, fallback `.in`, `noscript`, atau reduced-motion).
2. Saat GSAP aktif, tambahkan `html.gsap-anim` dan matikan `transition` CSS pada elemen yang dianimasikan GSAP agar tidak saling merebut.
3. Media query **tidak boleh** bersarang tanpa menutup blok induknya — ini pernah membuat aturan reduced-motion tidak berlaku di layar besar.
4. Setiap halaman baru wajib diuji pada tiga kondisi: animasi normal, reduced motion, dan JS dinonaktifkan.

---

## 4. Peta Halaman

| File | Isi | Status |
|------|-----|--------|
| `index.html` | Beranda: hero + video, tentang + visi/misi, portofolio pilihan, layanan, solusi, tim, testimoni, klien, kontak | ✅ dikerjakan, sedang diperbaiki |
| `layanan.html` | Dua bidang (Konten Kreatif & Solusi Digital) + daftar layanan dari admin + tautan ke produk | 🔴 perlu dibangun ulang |
| `produk-pos.html` | Detail ARTHFAEL POS | ⬜ belum |
| `produk-hris.html` | Detail HRIS | ⬜ belum |
| `produk-wenata.html` | Detail WENATA | ⬜ belum |
| `portofolio.html` | Semua karya + filter kategori | 🔴 perlu dibangun ulang |
| `proyek.html?id=N` | Detail satu proyek (pola tunggal, data dari admin) | ⬜ belum |
| `tentang.html` | Profil, visi, misi, tim, legalitas (jika diizinkan) | ⬜ belum |
| `kontak.html` | Formulir + WhatsApp + info | ⬜ belum |
| `admin.html` | Panel admin (eksklusi aturan satu-file, memakai `admin.css` + `admin.js`) | ✅ ada, perlu perluasan skema |

Aturan navigasi: **tautan hanya boleh menunjuk ke halaman yang sudah ada.** Selama sebuah halaman belum dibuat, navigasi tetap memakai anchor di beranda.

Alur beranda yang disepakati: Navigasi → Hero → Tentang + video → dua bidang layanan (Konten Kreatif & Solusi Digital sama kuat) → portofolio pilihan → klien/testimoni → ajakan konsultasi → footer.

---

## 5. Produk Digital

| Produk | Sifat | Fitur yang dikonfirmasi |
|--------|-------|-------------------------|
| **ARTHFAEL POS** | Aplikasi terpadu | Kasir/POS untuk retail, restoran, wisata, travel, laundry; gudang & stok opname; keuangan & laporan; tiket + validasi QR; reservasi camping & hiking; modul absensi QR |
| **HRIS** | Aplikasi **terpisah** dari POS | Absensi dengan foto + batas lokasi; penggajian |
| **WENATA** | Aplikasi sekolah | Absensi RFID; absensi manual oleh guru; LMS; dipakai SMK |

Batasan konten:
- Fitur HRIS dan WENATA di luar daftar atas **belum dikonfirmasi** → jangan dirinci.
- Travel & laundry pada POS terkonfirmasi sebagai tipe toko, tetapi rinciannya belum → jangan dikarang.
- IoT: yang sudah dibuat adalah absensi RFID dan sistem monitoring sensor; sisanya ditawarkan lewat konsultasi.
- `Absen.pdf` adalah manual modul absensi QR milik **POS**, bukan HRIS. Jangan digabung.

> Keputusan lama "aplikasi sekolah belum ditampilkan" **sudah dicabut** — WENATA ditampilkan dengan fitur terkonfirmasi saja.

---

## 6. Aturan Konten Khusus

- **Testimoni:** tiga data yang ada di DB adalah **draf/contoh**, bukan kutipan yang disetujui klien. Endpoint publik menyaring `is_draft = 0`, sehingga draf tidak tayang. Persetujuan dilakukan pengguna di admin — asisten tidak boleh menyetujui sendiri.
- **Legalitas/NIB & daftar nama klien:** belum dipublikasikan; perlu izin pengguna.
- **Tahun berdiri:** tidak terverifikasi → jangan menulis klaim seperti "SEJAK 2019".
- **Filter portofolio** berdasarkan jenis hasil karya (Video, Website, Aplikasi), bukan bidang layanan.
- **Detail proyek** memuat: cerita singkat, apa yang dikerjakan, galeri gambar (opsional — proyek dengan satu gambar harus tetap jalan), tautan hasil, CTA WhatsApp.

---

## 7. Profil Perusahaan

| Item | Keterangan |
|------|------------|
| Nama perusahaan | **PT Arthfael Creative Media** |
| Brand / domain | **ARTHFAEL.ID** — `www.arthfael.id` |
| Bidang | Animasi advertising, video service, film making, VFX, game development, aplikasi mobile & web |
| Direktur Utama | **Riyan Hendra Permana, S.T.** |
| Lokasi | Kampung Jaringao, RT 03/RW 05, Desa Panyocokan, Kecamatan Ciwidey, Kabupaten Bandung, Jawa Barat 40973 |
| Telepon / WhatsApp | 0821-3032-2023 (dikelola dari admin) |
| Email | arthfael@gmail.com |

**Visi:** Menjadi perusahaan terdepan di bidang seni visual dan teknologi yang menghadirkan karya dan solusi digital berkelas.

**Misi:** Memberikan layanan profesional dengan ide kreatif, membangun kemitraan jangka panjang, dan terus berinovasi mengikuti perkembangan teknologi.

### Pilar layanan (materi "Product Knowledge")
1. **Visual Art** — animasi advertising, VFX, film making, aset visual.
2. **Konten Kreator** — produksi konten kreatif, video, fotografi, pengelolaan media sosial.
3. **Visual Ads** — iklan visual, video ads, materi promosi.
4. **IT Solution** — website, aplikasi web & mobile, e-commerce, sistem informasi.

Detail IT Solution: perencanaan → analisis kebutuhan → prototipe → pengembangan → pengujian → peluncuran → pemeliharaan. Teknologi: HTML/CSS/JS (jQuery, Vue, React, Angular); PHP (Laravel/Lumen/CodeIgniter), Node.js, Python, Go, ASP.NET; MySQL/PostgreSQL/SQL Server, MongoDB/Firebase; WordPress/WooCommerce.

---

## 8. Portofolio & Tim (data saat ini)

| Proyek | Kategori | Tautan |
|--------|----------|--------|
| Aplikasi Manajemen Wisata Terintegrasi | Aplikasi | — (produk internal) |
| Website Rengganis Campsite | Website | Rengganiscampsite.id |
| Website Lembayung Pinus | Website | Lembayungpinus.id |
| Website MTs Wanasari | Website | mtswanasari.sch.id |
| Website RDM MTs Wanasari | Website | rdm.mtswanasari.sch.id |

Tim (7 orang, foto di `public/uploads/team/`): Riyan Hendra Permana (Direktur Utama), Yus (Head IT), Nazma (Finance & HRD), Viqri (Head IT Support), Ihsan (Head Team Content), Cantika (Team Content), Ahmad (IT Support).

Klien & mitra (logo pada company profile): Telkom Indonesia, PLN, LPDB KUMKM, PT. Forever Garmindo, Kabupaten Bandung, Palang Merah Indonesia, BNSP, Universitas Telkom, LSP, PGRI RI, Grand Sunshine Resort & Convention, Bali Sunshine Inn, Udupi Krishna Restaurant, Udupi Delicious, Konveksia, Lunahouse, Super Tani Indonesia, Al Ittifaq, KLIKSOAL, Aprointerior, Justus Steak House.

---

## 9. Keputusan Teknis

- **Stack:** Node.js (>= 22.5) murni, HTTP server bawaan, tanpa framework, tanpa build step.
- **Database:** SQLite via `node:sqlite`.
- **Front-end:** HTML, CSS, JavaScript murni; satu file per halaman (lihat §1.1).
- **Keamanan:** sesi cookie `HttpOnly` + `SameSite=Strict` bertanda tangan HMAC, password `scrypt`, rate-limit login, cek Origin, CSP + header keamanan, validasi tipe file unggahan.
- **CSP aktif:** `script-src 'self' 'unsafe-inline'` + YouTube; `frame-src` youtube/youtube-nocookie; `img-src 'self' data: https:`. Konsekuensi: pustaka JS wajib lokal; embed YouTube dan gambar https diizinkan.

```
src/db.js        # skema + seed
src/server.js    # HTTP server, API, sesi, upload
public/          # index.html + halaman lain (satu file per halaman), assets, uploads
tools/qa.js      # gerbang kualitas untuk SEMUA halaman
data/arthfael.db # database (auto-dibuat)
```

---

## 10. Gerbang Kualitas (`tools/qa.js`)

Skrip ini dijalankan di Chrome headless dan **wajib lulus seluruhnya** sebelum pekerjaan dinyatakan selesai. Ia memeriksa setiap halaman di `public/`:

1. Tidak ada `<link rel="stylesheet">` ke CSS bersama (penjaga aturan §1.1).
2. Semua aset internal yang dirujuk benar-benar ada (tidak ada 404).
3. Semua tautan internal (`href`/`src` lokal) menunjuk ke file yang ada.
4. Tidak ada error console atau exception.
5. Tidak ada overflow horizontal pada 390px dan 1440px.
6. Konten dari admin benar-benar ter-render (bukan hanya ada di DB).
7. Reduced motion → semua konten langsung terlihat.
8. JS dinonaktifkan → semua konten tetap terlihat.
9. Alur fungsional: filter, video, formulir, tautan WhatsApp.

Skrip ini adalah pengaman agar kejadian "halaman dibuat tanpa mengikuti acuan" tidak terulang.

---

## 11. Urutan Pengerjaan

1. **Dasar + beranda** — identitas visual, kontrak animasi, beranda bersih dari konten rekaan. *(sedang berjalan)*
2. **Layanan + detail produk** — `layanan.html`, `produk-pos.html`, `produk-hris.html`, `produk-wenata.html`.
3. **Portofolio + detail proyek + perluasan admin** — `portofolio.html`, `proyek.html`, skema galeri & cerita proyek.
4. **Tentang + kontak** — `tentang.html`, `kontak.html`.
5. **Uji menyeluruh** — `tools/qa.js` untuk semua halaman + alur admin → website.

---

## 12. Yang Masih Perlu Dilengkapi Pengguna

1. Persetujuan/penolakan tiga testimoni, lalu aktifkan di admin jika sudah disetujui klien.
2. Bio singkat tiap anggota tim.
3. Cerita, fitur, dan gambar galeri tiap proyek.
4. Instagram/resmi media sosial (saat ini kosong → tidak ditampilkan).
5. Konfirmasi detail fitur travel & laundry pada POS, serta fitur HRIS/WENATA di luar daftar §5.
6. Izin publikasi legalitas/NIB.
7. Kredensial admin produksi, domain, dan HTTPS.

---

*Dokumen ini dibuat dari penelaahan company profile 74 halaman, manual book aplikasi (FINANCE, Gudang, Absen, HIKKING, CAMP, KASIR RESTO), dan sesi brainstorming. Perbarui setiap kali ada keputusan baru.*
