'use strict';

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'arthfael.db');
const db = new DatabaseSync(DB_PATH);

// --- helpers -------------------------------------------------------------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(candidate, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// --- schema --------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  image TEXT,
  icon_image TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT,
  description TEXT,
  url TEXT,
  image TEXT,
  featured INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS team (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT,
  bio TEXT,
  photo TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_name TEXT NOT NULL,
  role TEXT,
  quote TEXT,
  rating INTEGER DEFAULT 5,
  is_draft INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  logo TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  message TEXT,
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  accent TEXT,
  tagline TEXT,
  eyebrow TEXT,
  feature_title TEXT,
  cta_title TEXT,
  cta_lead TEXT,
  wa_message TEXT,
  image TEXT,
  card_description TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_features (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS solutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  subtitle TEXT,
  detail TEXT,
  image TEXT,
  icon TEXT,
  icon_image TEXT,
  link_url TEXT,
  wa_message TEXT,
  sort_order INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS solution_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solution_id INTEGER NOT NULL,
  image TEXT,
  caption TEXT,
  sort_order INTEGER DEFAULT 0
);
`);

// --- migrations (aman untuk database yang sudah ada) ---------------------
function ensureColumns(table, columns) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  for (const [name, def] of columns) {
    if (!existing.includes(name)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
      console.log(`[migrate] ${table}.${name} ditambahkan.`);
    }
  }
}
ensureColumns('testimonials', [
  ['source', "TEXT DEFAULT 'admin'"],
  ['source_url', 'TEXT'],
  ['photo', 'TEXT'],
  ['review_date', 'TEXT'],
]);
ensureColumns('solutions', [['icon_image', 'TEXT']]);
ensureColumns('services', [['image', 'TEXT'], ['icon_image', 'TEXT']]);

// --- seed ----------------------------------------------------------------
function seed() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const provided = process.env.ADMIN_PASSWORD;
    const initialPassword = provided || crypto.randomBytes(12).toString('base64url');
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
      .run('admin', hashPassword(initialPassword));
    if (provided) {
      console.log('[seed] Admin dibuat -> username: admin | password: (dari ADMIN_PASSWORD)');
    } else {
      console.log('\n[seed] Admin dibuat dengan PASSWORD ACAK (ADMIN_PASSWORD tidak di-set):');
      console.log(`       username: admin | password: ${initialPassword}`);
      console.log('       >>> Simpan password ini dan segera ganti lewat panel admin.\n');
    }
  }

  const setSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  const defaults = {
    site_name: 'ARTHFAEL.ID',
    company_name: 'PT Arthfael Creative Media',
    tagline: 'Creative Media & Digital Solution',
    hero_eyebrow: 'Creative Media • Visual Art • IT Solution',
    hero_title: 'Kami merancang karya visual dan solusi digital yang menggerakkan bisnis.',
    hero_subtitle:
      'PT Arthfael Creative Media menghadirkan animasi, produksi video, konten kreatif, visual ads, hingga pengembangan aplikasi dan sistem digital untuk brand dan institusi.',
    about:
      'PT Arthfael Creative Media adalah perusahaan kreatif yang bergerak di bidang seni visual dan teknologi. Kami memadukan ide kreatif, produksi berkualitas, dan rekayasa perangkat lunak untuk membantu bisnis tampil lebih kuat di era digital.',
    vision:
      'Menjadi perusahaan terdepan di bidang seni visual dan teknologi yang menghadirkan karya dan solusi digital berkelas.',
    mission:
      'Memberikan layanan profesional dengan ide kreatif, membangun kemitraan jangka panjang, dan terus berinovasi mengikuti perkembangan teknologi.',
    address:
      'Kampung Jaringao, RT 03/RW 05, Desa Panyocokan, Kecamatan Ciwidey, Kabupaten Bandung, Jawa Barat 40973',
    phone: '0821-3032-2023',
    whatsapp: '6282130322023',
    email: 'arthfael@gmail.com',
    instagram: '',
    maps_query: 'Ciwidey, Kabupaten Bandung, Jawa Barat',
    video_id: '1ipLcpKgLXs',
    // --- gambar utama ---
    hero_image: '/assets/img/hero.webp',
    hero_image_shape: 'circle',
    hero_image_size: '600',
    hero_image_fit: 'cover',
    video_size: '310',
    about_image: '/assets/img/hero.webp',
    about_image_2: '',
    video_poster: '/assets/img/company-profile.jpg',
    // --- footer ---
    footer_tagline: 'Studio kreatif dan solusi digital dari Ciwidey, Bandung.',
    footer_copyright: 'PT Arthfael Creative Media. Seluruh hak cipta dilindungi.',
    // --- Beranda ---
    home_hero_line1: 'We are *creative*',
    home_hero_line2: 'digital solution',
    home_about_eyebrow: 'Selamat Datang',
    home_about_title: 'Studio Kreatif & Teknologi dari Ciwidey',
    home_offer_eyebrow: 'Apa Yang Kami Tawarkan',
    home_offer_title: 'Memberi Ide Besar untuk Bisnis Anda',
    home_feature_eyebrow: 'Solusi Unggulan',
    home_feature_title: 'Aplikasi Manajemen Wisata Terintegrasi',
    home_feature_desc:
      'Produk dan solusi digital yang kami tonjolkan untuk membantu operasional bisnis, institusi, dan destinasi wisata berjalan lebih rapi dan efisien.',
    home_team_eyebrow: 'Tim Kami',
    home_team_title: 'Orang-orang di Balik Karya',
    home_contact_eyebrow: 'Kontak',
    home_contact_title: 'Mari Mulai Proyek Anda',
    home_contact_lead:
      'Ceritakan kebutuhan Anda — kami akan membantu menemukan solusi kreatif dan digital yang tepat.',
    // --- Layanan ---
    layanan_hero_eyebrow: 'Layanan kami',
    layanan_hero_title: 'Studio kreatif & *teknologi*',
    layanan_hero_lead:
      'Konten kreatif dan solusi digital untuk membantu mewujudkan kebutuhan bisnis dan institusi Anda.',
    layanan_pillar_eyebrow: 'Dua bidang utama',
    layanan_pillar_title: 'Kreativitas bertemu teknologi',
    layanan_services_eyebrow: 'Layanan',
    layanan_services_title: 'Apa yang kami kerjakan',
    layanan_products_eyebrow: 'Produk digital',
    layanan_products_title: 'Solusi untuk kebutuhan Anda',
    layanan_cta_title: 'Punya ide untuk dikerjakan?',
    layanan_cta_lead: 'Ceritakan kebutuhan Anda kepada kami.',
    // --- Portofolio ---
    portofolio_hero_title: 'Semua Karya *Kami*',
    portofolio_hero_lead:
      'Sebagian proyek yang telah kami kerjakan — mulai dari website institusi dan destinasi wisata hingga aplikasi operasional terpadu. Saring berdasarkan jenis hasil karya.',
    // --- Tentang ---
    tentang_hero_eyebrow: 'Tentang kami',
    tentang_hero_title: 'Perusahaan di balik *karya*',
    tentang_visi_eyebrow: 'Arah kami',
    tentang_visi_title: 'Visi & misi',
    tentang_team_eyebrow: 'Tim kami',
    tentang_team_title: 'Orang-orang di balik layar',
    tentang_cta_title: 'Ingin bekerja sama?',
    tentang_cta_lead: 'Mari berkenalan lebih jauh dan diskusikan kebutuhan Anda.',
    // --- Kontak ---
    kontak_hero_eyebrow: 'Kontak',
    kontak_hero_title: 'Mari *berbicara*',
    kontak_hero_lead:
      'Punya pertanyaan atau ingin memulai proyek? Hubungi kami lewat jalur yang paling nyaman untuk Anda.',
    kontak_info_eyebrow: 'Informasi kontak',
    kontak_map_eyebrow: 'Lokasi',
    kontak_map_title: 'Temukan kami',
    // --- Proyek (detail) ---
    proyek_cta_title: 'Punya proyek serupa?',
    proyek_cta_lead: 'Mari diskusikan kebutuhan Anda dengan tim kami.',
    proyek_others_eyebrow: 'Proyek lainnya',
    proyek_others_title: 'Karya lain dari kami',
  };
  for (const [k, v] of Object.entries(defaults)) setSetting.run(k, v);

  const serviceCount = db.prepare('SELECT COUNT(*) AS c FROM services').get().c;
  if (serviceCount === 0) {
    const ins = db.prepare('INSERT INTO services (title, description, icon, sort_order) VALUES (?, ?, ?, ?)');
    ins.run(
      'Visual Art',
      'Animasi advertising, VFX, film making, dan pengembangan aset visual untuk kebutuhan brand.',
      'palette',
      1
    );
    ins.run(
      'Konten Kreator',
      'Produksi konten kreatif, video, fotografi, dan pengelolaan konten media sosial yang konsisten.',
      'camera',
      2
    );
    ins.run(
      'Visual Ads',
      'Perancangan iklan visual, video ads, dan materi promosi yang komunikatif serta menarik.',
      'megaphone',
      3
    );
    ins.run(
      'IT Solution',
      'Pengembangan website, aplikasi web & mobile, e-commerce, hingga sistem informasi yang dapat disesuaikan dan diskalakan.',
      'code',
      4
    );
  }

  const projectCount = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
  if (projectCount === 0) {
    const ins = db.prepare(
      'INSERT INTO projects (title, category, description, url, image, featured, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    ins.run(
      'Aplikasi Manajemen Wisata Terintegrasi',
      'Aplikasi',
      'Sistem pengelolaan wisata dengan ticketing, POS, reservasi online, serta manajemen keuangan (laba-rugi & pajak). Digunakan di Rengganis Campsite dan Lembayung Pinus untuk kegiatan hiking dan camping.',
      '',
      '',
      1,
      1
    );
    ins.run(
      'Website Rengganis Campsite',
      'Website',
      'Website resmi Rengganis Campsite dengan informasi area camping, reservasi, dan integrasi sistem manajemen wisata.',
      'https://Rengganiscampsite.id',
      '',
      1,
      2
    );
    ins.run(
      'Website Lembayung Pinus',
      'Website',
      'Website resmi Lembayung Pinus untuk pengalaman hiking dan camping, terintegrasi dengan sistem ticketing dan reservasi.',
      'https://Lembayungpinus.id',
      '',
      1,
      3
    );
    ins.run(
      'Website MTs Wanasari',
      'Website',
      'Website resmi madrasah untuk informasi profil, berita, dan kegiatan sekolah.',
      'https://mtswanasari.sch.id',
      '',
      0,
      4
    );
    ins.run(
      'Website RDM MTs Wanasari',
      'Website',
      'Website pendukung (RDM) MTs Wanasari untuk layanan informasi madrasah.',
      'https://rdm.mtswanasari.sch.id',
      '',
      0,
      5
    );
  }

  const teamCount = db.prepare('SELECT COUNT(*) AS c FROM team').get().c;
  if (teamCount === 0) {
    const ins = db.prepare('INSERT INTO team (name, role, bio, photo, sort_order) VALUES (?, ?, ?, ?, ?)');
    ins.run('Riyan Hendra Permana', 'Direktur Utama', '', '/uploads/team/RYAN (2).webp', 1);
    ins.run('Yus', 'Head IT', '', '/uploads/team/YUS.webp', 2);
    ins.run('Nazma', 'Finance & HRD', '', '/uploads/team/NAZMA (2).webp', 3);
    ins.run('Viqri', 'Head IT Support', '', '/uploads/team/VIQRI (2).webp', 4);
    ins.run('Ihsan', 'Head Team Content', '', '/uploads/team/IHSAN (2).webp', 5);
    ins.run('Cantika', 'Team Content', '', '/uploads/team/CANTIKA (2).webp', 6);
    ins.run('Ahmad', 'IT Support', '', '/uploads/team/AHMAD (2).webp', 7);
  }

  const testimonialCount = db.prepare('SELECT COUNT(*) AS c FROM testimonials').get().c;
  if (testimonialCount === 0) {
    const ins = db.prepare(
      'INSERT INTO testimonials (client_name, role, quote, rating, is_draft, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    ins.run(
      'Rengganis Campsite',
      'Pengelola Area Camping',
      'Sistem yang dibuat sangat membantu pengelolaan tiket dan reservasi. Laporan keuangan jadi lebih rapi dan mudah dipantau.',
      5,
      1,
      1
    );
    ins.run(
      'Lembayung Pinus',
      'Pengelola Wisata',
      'Tim Arthfael responsif dan memahami kebutuhan operasional kami. Proses booking jadi lebih cepat dan tertata.',
      5,
      1,
      2
    );
    ins.run(
      'MTs Wanasari',
      'Institusi Pendidikan',
      'Website madrasah kami tampil lebih profesional dan informatif. Proses pengerjaan berjalan sesuai jadwal.',
      5,
      1,
      3
    );
  }

  const clientCount = db.prepare('SELECT COUNT(*) AS c FROM clients').get().c;
  if (clientCount === 0) {
    const ins = db.prepare('INSERT INTO clients (name, logo, sort_order) VALUES (?, ?, ?)');
    const names = [
      'Telkom Indonesia',
      'PLN',
      'LPDB KUMKM',
      'PT. Forever Garmindo',
      'KABUPATEN BANDUNG',
      'Palang Merah Indonesia',
      'BNSP',
      'Universitas Telkom',
      'PGRI Republik Indonesia',
      'Grand Sunshine Resort & Convention',
      'Bali Sunshine Inn',
      'Udupi Krishna Restaurant',
      'Udupi Delicious',
      'Konveksia',
      'Lunahouse',
      'Super Tani Indonesia',
      'Al Ittifaq',
      'KLIKSOAL',
      'Aprointerior',
      'Justus Steak House',
    ];
    names.forEach((n, i) => ins.run(n, '', i + 1));
  }

  // --- produk & fitur ---
  const prodCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (prodCount === 0) {
    const insP = db.prepare(
      `INSERT INTO products (slug, name, accent, tagline, eyebrow, feature_title, cta_title, cta_lead, wa_message, image, card_description, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insF = db.prepare('INSERT INTO product_features (product_id, title, description, sort_order) VALUES (?, ?, ?, ?)');

    const pPos = insP.run(
      'pos',
      'ARTHFAEL POS',
      'POS',
      'Aplikasi terpadu untuk mengelola kasir dan operasional usaha Anda dalam satu sistem.',
      'Fitur',
      'Yang dapat Anda kelola',
      'Butuh penjelasan lebih lanjut?',
      'Kami siap mendiskusikan kebutuhan spesifik usaha Anda.',
      'Halo Arthfael, saya ingin bertanya tentang ARTHFAEL POS.',
      '',
      'Aplikasi terpadu untuk kasir dan operasional usaha.',
      1
    ).lastInsertRowid;
    [
      ['Kasir (POS)', 'Untuk retail, restoran, wisata, travel, dan laundry.'],
      ['Gudang & stok opname', 'Kelola persediaan dan stok barang.'],
      ['Keuangan & laporan', 'Catatan keuangan dan laporan yang tertata.'],
      ['Tiket & validasi QR', 'Penjualan tiket dengan validasi kode QR.'],
      ['Reservasi camping & hiking', 'Pemesanan untuk kegiatan camping dan hiking.'],
      ['Modul absensi QR', 'Pencatatan kehadiran dengan kode QR.'],
    ].forEach(([t, d], i) => insF.run(pPos, t, d, i + 1));

    const pHris = insP.run(
      'hris',
      'ARTHFAEL HRIS',
      'HRIS',
      'Aplikasi terpisah untuk mengelola kehadiran dan penggajian karyawan.',
      'Fitur',
      'Yang dapat Anda kelola',
      'Butuh penjelasan lebih lanjut?',
      'Kami siap mendiskusikan kebutuhan pengelolaan karyawan Anda.',
      'Halo Arthfael, saya ingin bertanya tentang HRIS.',
      '',
      'Aplikasi terpisah untuk absensi dengan foto dan lokasi serta penggajian.',
      2
    ).lastInsertRowid;
    [
      ['Absensi dengan foto', 'Pencatatan kehadiran dengan verifikasi foto.'],
      ['Absensi dengan batas lokasi', 'Absen hanya dalam area lokasi yang ditentukan.'],
      ['Penggajian', 'Kelola perhitungan gaji karyawan.'],
    ].forEach(([t, d], i) => insF.run(pHris, t, d, i + 1));

    const pWen = insP.run(
      'wenata',
      'WENATA',
      '',
      'Aplikasi sekolah untuk memudahkan pengelolaan kehadiran dan pembelajaran.',
      'Fitur',
      'Yang dapat Anda kelola',
      'Butuh penjelasan lebih lanjut?',
      'Kami siap mendiskusikan kebutuhan sekolah Anda.',
      'Halo Arthfael, saya ingin bertanya tentang WENATA.',
      '',
      'Aplikasi sekolah untuk absensi RFID, absensi manual oleh guru, dan LMS.',
      3
    ).lastInsertRowid;
    [
      ['Absensi RFID', 'Pencatatan kehadiran menggunakan kartu RFID.'],
      ['Absensi manual oleh guru', 'Guru dapat mencatat kehadiran secara manual.'],
      ['LMS', 'Learning Management System untuk kegiatan pembelajaran.'],
    ].forEach(([t, d], i) => insF.run(pWen, t, d, i + 1));

    console.log('[seed] Produk & fitur dibuat (POS, HRIS, WENATA).');
  }

  // --- solusi unggulan (Beranda) ---
  const solCount = db.prepare('SELECT COUNT(*) AS c FROM solutions').get().c;
  if (solCount === 0) {
    const insS = db.prepare(
      `INSERT INTO solutions (title, subtitle, detail, image, icon, link_url, wa_message, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insS.run(
      'Arthfael POS',
      'Kasir & operasional usaha dalam satu sistem.',
      'Aplikasi terpadu untuk mengelola kasir dan operasional usaha Anda — mendukung retail, restoran, wisata, travel, hingga laundry. Dilengkapi gudang & stok opname, laporan keuangan, tiket dengan validasi QR, reservasi camping & hiking, serta modul absensi QR.',
      '',
      'cart',
      '/produk-pos.html',
      'Halo Arthfael, saya ingin bertanya tentang ARTHFAEL POS.',
      1,
      1
    );
    insS.run(
      'Arthfael HRIS',
      'Kehadiran & penggajian karyawan yang rapi.',
      'Aplikasi khusus untuk mengelola kehadiran dan penggajian karyawan. Absensi dapat dilengkapi verifikasi foto dan batas lokasi, sehingga pencatatan kehadiran lebih akurat dan perhitungan gaji lebih tertata.',
      '',
      'users',
      '/produk-hris.html',
      'Halo Arthfael, saya ingin bertanya tentang HRIS.',
      2,
      1
    );
    insS.run(
      'WENATA',
      'Aplikasi sekolah untuk absensi & pembelajaran.',
      'Aplikasi sekolah untuk memudahkan pengelolaan kehadiran dan pembelajaran — mendukung absensi RFID, absensi manual oleh guru, serta Learning Management System (LMS) untuk kegiatan belajar mengajar.',
      '',
      'book',
      '/produk-wenata.html',
      'Halo Arthfael, saya ingin bertanya tentang WENATA.',
      3,
      1
    );
    console.log('[seed] Solusi unggulan dibuat (Arthfael POS, HRIS, WENATA).');
  }
}

seed();

module.exports = { db, hashPassword, verifyPassword, DB_PATH };
