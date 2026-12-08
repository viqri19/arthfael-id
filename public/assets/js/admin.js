'use strict';

/* =========================================================
   ARTHFAEL.ID — Admin Panel App
   ========================================================= */

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

const content = $('#content');
const pageTitle = $('#pageTitle');
let CURRENT = 'dashboard';
let CACHE = {};

const TITLES = {
  dashboard: 'Dashboard',
  settings: 'Pengaturan Situs',
  services: 'Layanan',
  products: 'Produk',
  solutions: 'Solusi Unggulan',
  projects: 'Portofolio',
  team: 'Tim',
  testimonials: 'Testimoni',
  clients: 'Klien',
  messages: 'Pesan Masuk',
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- toast ---------------- */
let toastTimer;
function toast(msg, type = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show' + (type === 'error' ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), 2800);
}

/* ---------------- api ---------------- */
async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    ...opts,
  });
  if (res.status === 401) {
    showLogin();
    throw new Error('unauth');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

/* ---------------- auth ---------------- */
function showLogin() {
  $('#adminApp').hidden = true;
  $('#loginScreen').style.display = 'grid';
}
function showApp(username) {
  $('#loginScreen').style.display = 'none';
  $('#adminApp').hidden = false;
  $('#userName').textContent = username || 'admin';
  $('#userAvatar').textContent = (username || 'A')[0].toUpperCase();
  loadMessagesBadge();
  navigate('dashboard');
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#loginError');
  err.textContent = '';
  const username = $('#username').value.trim();
  const password = $('#password').value;
  try {
    const data = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    showApp(data.username);
  } catch (ex) {
    err.textContent = ex.message === 'unauth' ? 'Sesi berakhir.' : ex.message;
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
  showLogin();
});

/* ---------------- navigation ---------------- */
$('#sidebarNav').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  navigate(btn.dataset.tab);
  $('#sidebar').classList.remove('open');
});
$('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

function setActive(tab) {
  $$('#sidebarNav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  pageTitle.textContent = TITLES[tab] || tab;
  CURRENT = tab;
}

function navigate(tab) {
  setActive(tab);
  const fn = {
    dashboard: renderDashboard,
    settings: renderSettings,
    services: () => renderCrud('services'),
    products: renderProducts,
    solutions: () => renderCrud('solutions'),
    projects: () => renderCrud('projects'),
    team: () => renderCrud('team'),
    testimonials: () => renderCrud('testimonials'),
    clients: () => renderCrud('clients'),
    messages: renderMessages,
  }[tab];
  content.innerHTML = '<div class="empty">Memuat…</div>';
  fn().catch((e) => {
    if (e.message !== 'unauth') {
      content.innerHTML = `<div class="empty">Gagal memuat: ${esc(e.message)}</div>`;
    }
  });
}

/* ---------------- dashboard ---------------- */
async function renderDashboard() {
  const [contentData, msgs] = await Promise.all([
    api('/api/content'),
    api('/api/admin/messages'),
  ]);
  CACHE.content = contentData;
  const unread = msgs.messages.filter((m) => !m.is_read).length;
  updateBadge(unread);
  const d = contentData;
  content.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><small>Layanan</small><strong>${d.services.length}</strong></div>
      <div class="stat-card"><small>Portofolio</small><strong>${d.projects.length}</strong></div>
      <div class="stat-card"><small>Anggota Tim</small><strong>${d.team.length}</strong></div>
      <div class="stat-card gold"><small>Pesan Belum Dibaca</small><strong>${unread}</strong></div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h3>Selamat datang 👋</h3><p>Kelola konten website company profile dari sini.</p></div></div>
      <p style="color:var(--ink-soft);font-size:0.92rem;">Gunakan menu di samping untuk mengubah pengaturan, layanan, portofolio, tim, testimoni, klien, dan membaca pesan dari formulir kontak. Perubahan langsung tampil di website.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px;">
        <a href="/" target="_blank" rel="noopener" class="btn-admin btn-dark">Lihat Situs</a>
        <button class="btn-admin btn-outline" id="dashSettings">Edit Info Perusahaan</button>
        <button class="btn-admin btn-outline" id="dashProjects">Kelola Portofolio</button>
      </div>
    </div>`;
  $('#dashSettings').addEventListener('click', () => navigate('settings'));
  $('#dashProjects').addEventListener('click', () => navigate('projects'));
}

/* ---------------- settings ---------------- */
const SETTING_GROUPS = [
  {
    group: 'Umum',
    fields: [
      ['company_name', 'Nama Perusahaan', 'text'],
      ['site_name', 'Nama Situs / Brand', 'text'],
      ['hero_subtitle', 'Hero Beranda — Subjudul', 'textarea'],
      ['about', 'Tentang Perusahaan', 'textarea'],
      ['vision', 'Visi', 'textarea'],
      ['mission', 'Misi', 'textarea'],
      ['address', 'Alamat', 'textarea'],
      ['phone', 'Telepon / WhatsApp (tampilan)', 'text'],
      ['whatsapp', 'Nomor WhatsApp (format 62…)', 'text'],
      ['email', 'Email', 'text'],
      ['instagram', 'Instagram (URL lengkap)', 'text'],
      ['video_id', 'Video Company Profile (YouTube ID)', 'text'],
      ['maps_query', 'Lokasi Peta (kata kunci Google Maps)', 'text'],
    ],
  },
  {
    group: 'Gambar',
    fields: [
      ['hero_image', 'Gambar Hero — di belakang teks (boleh PNG transparan)', 'image', 'Rasio 1:1 — desain 1200×1200 px (PNG transparan). Tidak tampil di mobile.'],
      ['hero_image_shape', 'Bentuk Gambar Hero', 'select', 'circle~Lingkaran|rounded~Kotak lembut|square~Kotak'],
      ['hero_image_size', 'Ukuran Gambar Hero (lebar)', 'range', '200|760|10|px'],
      ['hero_image_fit', 'Penyesuaian Gambar Hero', 'select', 'cover~Isi penuh (cover)|contain~Utuh (contain)'],
      ['video_poster', 'Poster Video — kartu kecil di depan (kanan-bawah)', 'image', 'Rasio 16:9 — desain 1280×720 px.'],
      ['video_size', 'Ukuran Kartu Video (lebar)', 'range', '200|480|10|px'],
      ['about_image', 'Gambar Tentang #1 — tile besar (kiri)', 'image', 'Rasio 3:4 (potrait) — desain 900×1200 px.'],
      ['about_image_2', 'Gambar Tentang #2 — tile kecil (kanan, opsional)', 'image', 'Rasio 3:4 (potrait) — desain 900×1200 px. Kosongkan untuk ikon default.'],
    ],
  },
  {
    group: 'Footer',
    fields: [
      ['footer_tagline', 'Slogan Footer', 'textarea'],
      ['footer_copyright', 'Teks Hak Cipta', 'text'],
    ],
  },
  {
    group: 'Beranda',
    fields: [
      ['home_hero_line1', 'Hero — Baris 1 (*kata* = aksen oranye)', 'text'],
      ['home_hero_line2', 'Hero — Baris 2', 'text'],
      ['home_about_eyebrow', 'Tentang — Label Kecil', 'text'],
      ['home_about_title', 'Tentang — Judul', 'text'],
      ['home_offer_eyebrow', 'Layanan — Label Kecil', 'text'],
      ['home_offer_title', 'Layanan — Judul', 'text'],
      ['home_feature_eyebrow', 'Solusi Unggulan — Label Kecil', 'text'],
      ['home_feature_title', 'Solusi Unggulan — Judul', 'text'],
      ['home_feature_desc', 'Solusi Unggulan — Deskripsi', 'textarea'],
      ['home_team_eyebrow', 'Tim — Label Kecil', 'text'],
      ['home_team_title', 'Tim — Judul', 'text'],
      ['home_contact_eyebrow', 'Kontak — Label Kecil', 'text'],
      ['home_contact_title', 'Kontak — Judul', 'text'],
      ['home_contact_lead', 'Kontak — Deskripsi', 'textarea'],
    ],
  },
  {
    group: 'Layanan',
    fields: [
      ['layanan_hero_eyebrow', 'Hero — Label Kecil', 'text'],
      ['layanan_hero_title', 'Hero — Judul (*kata* = aksen)', 'text'],
      ['layanan_hero_lead', 'Hero — Subjudul', 'textarea'],
      ['layanan_pillar_eyebrow', 'Bidang Utama — Label Kecil', 'text'],
      ['layanan_pillar_title', 'Bidang Utama — Judul', 'text'],
      ['layanan_services_eyebrow', 'Daftar Layanan — Label Kecil', 'text'],
      ['layanan_services_title', 'Daftar Layanan — Judul', 'text'],
      ['layanan_products_eyebrow', 'Produk Digital — Label Kecil', 'text'],
      ['layanan_products_title', 'Produk Digital — Judul', 'text'],
      ['layanan_cta_title', 'CTA — Judul', 'text'],
      ['layanan_cta_lead', 'CTA — Deskripsi', 'text'],
    ],
  },
  {
    group: 'Portofolio',
    fields: [
      ['portofolio_hero_title', 'Hero — Judul (*kata* = aksen)', 'text'],
      ['portofolio_hero_lead', 'Hero — Subjudul', 'textarea'],
    ],
  },
  {
    group: 'Tentang',
    fields: [
      ['tentang_hero_eyebrow', 'Hero — Label Kecil', 'text'],
      ['tentang_hero_title', 'Hero — Judul (*kata* = aksen)', 'text'],
      ['tentang_visi_eyebrow', 'Visi & Misi — Label Kecil', 'text'],
      ['tentang_visi_title', 'Visi & Misi — Judul', 'text'],
      ['tentang_team_eyebrow', 'Tim — Label Kecil', 'text'],
      ['tentang_team_title', 'Tim — Judul', 'text'],
      ['tentang_cta_title', 'CTA — Judul', 'text'],
      ['tentang_cta_lead', 'CTA — Deskripsi', 'text'],
    ],
  },
  {
    group: 'Kontak',
    fields: [
      ['kontak_hero_eyebrow', 'Hero — Label Kecil', 'text'],
      ['kontak_hero_title', 'Hero — Judul (*kata* = aksen)', 'text'],
      ['kontak_hero_lead', 'Hero — Subjudul', 'textarea'],
      ['kontak_info_eyebrow', 'Info Kontak — Label Kecil', 'text'],
      ['kontak_map_eyebrow', 'Peta — Label Kecil', 'text'],
      ['kontak_map_title', 'Peta — Judul', 'text'],
    ],
  },
  {
    group: 'Detail Proyek',
    fields: [
      ['proyek_cta_title', 'CTA — Judul', 'text'],
      ['proyek_cta_lead', 'CTA — Deskripsi', 'text'],
      ['proyek_others_eyebrow', 'Proyek Lainnya — Label Kecil', 'text'],
      ['proyek_others_title', 'Proyek Lainnya — Judul', 'text'],
    ],
  },
];
const SETTING_FIELDS = SETTING_GROUPS.reduce((acc, g) => acc.concat(g.fields), []);

async function renderSettings() {
  const { settings } = await api('/api/content');
  CACHE.settings = settings;
  const tabs = SETTING_GROUPS.map((g) => ({ key: g.group, label: g.group })).concat([{ key: 'Keamanan', label: 'Keamanan' }]);
  content.innerHTML = `
    <div class="panel">
      <div class="panel-head"><div><h3>Pengaturan Situs</h3><p>Kelola konten per bagian lewat tab. Perubahan langsung diterapkan ke halaman publik. Tanda <b>*kata*</b> pada judul = aksen oranye.</p></div></div>
      <div class="tabs" id="settingsTabs" role="tablist">
        ${tabs
          .map(
            (t, i) =>
              `<button type="button" class="tab${i === 0 ? ' tab--active' : ''}" role="tab" data-tabbtn="${i}">${esc(t.label)}</button>`
          )
          .join('')}
      </div>
      <form id="settingsForm">
        ${SETTING_GROUPS.map(
          (g, i) => `
          <div class="tab-panel${i === 0 ? ' tab-panel--active' : ''}" data-tabpanel="${i}">
            ${g.fields.map((f) => fieldHtml(f[0], f[1], f[2], settings[f[0]], f[3] || '')).join('')}
          </div>`
        ).join('')}
        <div class="tab-panel" data-tabpanel="${SETTING_GROUPS.length}">
          <div class="field-row">
            <div class="field"><label>Password Saat Ini</label><input name="current" type="password" autocomplete="current-password" /></div>
            <div class="field"><label>Password Baru (min. 6 karakter)</label><input name="next" type="password" autocomplete="new-password" /></div>
          </div>
          <button type="button" class="btn-admin btn-dark" id="passwordBtn">Ganti Password</button>
        </div>
        <div class="settings-actions" id="settingsActions"><button type="submit" class="btn-admin btn-primary">Simpan Perubahan</button></div>
      </form>
    </div>`;

  const tabBtns = $$('#settingsTabs .tab');
  const panels = $$('#settingsForm .tab-panel');
  const actions = $('#settingsActions');
  const kemananIndex = SETTING_GROUPS.length;
  let activeTab = typeof renderSettings._active === 'number' ? renderSettings._active : 0;
  function setTab(i) {
    activeTab = i;
    renderSettings._active = i;
    tabBtns.forEach((b, bi) => b.classList.toggle('tab--active', bi === i));
    panels.forEach((p, pi) => p.classList.toggle('tab-panel--active', pi === i));
    /* sembunyikan bar Simpan saat di tab Keamanan (punya tombol sendiri) */
    actions.style.display = i === kemananIndex ? 'none' : '';
  }
  tabBtns.forEach((b, i) => b.addEventListener('click', () => setTab(i)));
  setTab(activeTab);

  mountUploads($('#settingsForm'));
  $$('#settingsForm input[type="range"]').forEach((inp) => {
    const out = $('.range-val[data-for="' + inp.name + '"]');
    inp.addEventListener('input', () => {
      if (out) out.textContent = inp.value + (inp.dataset.unit || '');
    });
  });
  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {};
    SETTING_FIELDS.forEach(([k]) => {
      const el = $('#settingsForm [name="' + k + '"]');
      if (el) body[k] = el.value;
    });
    try {
      await api('/api/admin/settings', { method: 'POST', body: JSON.stringify(body) });
      toast('Pengaturan disimpan.');
    } catch (ex) {
      toast(ex.message, 'error');
    }
  });

  $('#passwordBtn').addEventListener('click', async () => {
    const cur = $('#settingsForm [name="current"]');
    const nxt = $('#settingsForm [name="next"]');
    try {
      await api('/api/admin/password', {
        method: 'POST',
        body: JSON.stringify({ current: cur.value, next: nxt.value }),
      });
      toast('Password berhasil diubah.');
      cur.value = '';
      nxt.value = '';
    } catch (ex) {
      toast(ex.message, 'error');
    }
  });
}

function fieldHtml(name, label, type, value = '', hint = '') {
  const v = esc(value || '');
  if (type === 'image') {
    return `<div class="field"><label>${esc(label)}</label>
      <input type="file" accept="image/*" data-upload="${name}" />
      <input type="hidden" name="${name}" value="${v}" />
      <div class="upload-preview"><img id="prev_${name}" src="${v}" style="${v ? '' : 'display:none'}" alt="" /></div>
      <div class="field-hint">${esc(hint || 'Format: JPG, PNG, WEBP. Maks 5MB.')}</div>
    </div>`;
  }
  if (type === 'select') {
    const opts = (hint || '').split('|').map((pair) => {
      const [val, lab] = pair.split('~');
      return `<option value="${esc(val)}"${String(value) === String(val) ? ' selected' : ''}>${esc(lab || val)}</option>`;
    }).join('');
    return `<div class="field"><label>${esc(label)}</label><select name="${name}">${opts}</select></div>`;
  }
  if (type === 'range') {
    // hint format: "min|max|step|satuan"
    const [mn, mx, st, unit] = (hint || '0|100|1|').split('|');
    return `<div class="field"><label>${esc(label)} <span class="range-val" data-for="${name}">${v}${esc(unit || '')}</span></label>
      <input type="range" name="${name}" min="${mn}" max="${mx}" step="${st || 1}" value="${v}" data-unit="${esc(unit || '')}" />
    </div>`;
  }
  const control =
    type === 'textarea'
      ? `<textarea name="${name}" rows="3">${v}</textarea>`
      : `<input name="${name}" type="${type}" value="${v}" />`;
  return `<div class="field"><label>${esc(label)}</label>${control}${hint ? `<div class="field-hint">${esc(hint)}</div>` : ''}</div>`;
}

/* bind all [data-upload] file inputs within a scope to POST /api/admin/upload */
function mountUploads(scope) {
  scope.querySelectorAll('[data-upload]').forEach((inp) => {
    if (inp.dataset.bound) return;
    inp.dataset.bound = '1';
    inp.addEventListener('change', async () => {
      const file = inp.files[0];
      if (!file) return;
      const name = inp.dataset.upload;
      const fd = new FormData();
      fd.append('file', file);
      try {
        const { url } = await api('/api/admin/upload', { method: 'POST', body: fd });
        const hidden = scope.querySelector(`[name="${name}"]`);
        if (hidden) hidden.value = url;
        const prev = scope.querySelector('#prev_' + name);
        if (prev) {
          prev.src = url;
          prev.style.display = 'block';
        }
        toast('Gambar diunggah.');
      } catch (ex) {
        toast(ex.message, 'error');
      }
    });
  });
}

/* ---------------- generic CRUD ---------------- */
const SCHEMAS = {
  services: {
    title: 'Layanan',
    endpoint: 'services',
    singular: 'Layanan',
    thumb: null,
    list: (it) => ({ title: it.title, sub: it.description }),
    fields: [
      { name: 'title', label: 'Nama Layanan', type: 'text', required: true },
      { name: 'icon', label: 'Ikon (preset)', type: 'select', options: [['palette', 'Visual Art (palet)'], ['camera', 'Konten (kamera)'], ['megaphone', 'Ads (megafon)'], ['code', 'IT (kode)'], ['default', 'Umum']], hint: 'Dipakai bila "Ikon Gambar" kosong.' },
      { name: 'icon_image', label: 'Ikon Gambar (opsional — menggantikan ikon preset)', type: 'image', hint: 'Ikon tampil di kotak saat Foto Layanan kosong. Disarankan PNG/SVG transparan 512×512 px (persegi), maks 5MB.' },
      { name: 'description', label: 'Deskripsi', type: 'textarea' },
      { name: 'image', label: 'Gambar Layanan (opsional)', type: 'image', hint: 'Foto besar baris layanan. Disarankan 1200×900 px (rasio 4:3), JPG/PNG/WEBP, maks 5MB.' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
  projects: {
    title: 'Portofolio',
    endpoint: 'projects',
    singular: 'Proyek',
    thumb: 'image',
    list: (it) => ({ title: it.title, sub: `${it.category || ''}${it.url ? ' • ' + it.url : ''}` }),
    fields: [
      { name: 'title', label: 'Judul Proyek', type: 'text', required: true },
      { name: 'category', label: 'Kategori', type: 'select', options: [['Aplikasi', 'Aplikasi'], ['Website', 'Website'], ['Konten', 'Konten'], ['Visual', 'Visual'], ['Lainnya', 'Lainnya']] },
      { name: 'description', label: 'Deskripsi', type: 'textarea' },
      { name: 'url', label: 'Tautan (URL)', type: 'text', placeholder: 'https://…' },
      { name: 'image', label: 'Gambar', type: 'image', hint: 'Tampil sebagai kartu portofolio. Disarankan 1600×1000 px (rasio 16:10), JPG/PNG/WEBP, maks 5MB.' },
      { name: 'featured', label: 'Tampilkan sebagai Unggulan', type: 'checkbox' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
  team: {
    title: 'Tim',
    endpoint: 'team',
    singular: 'Anggota Tim',
    thumb: 'photo',
    list: (it) => ({ title: it.name, sub: it.role }),
    fields: [
      { name: 'name', label: 'Nama', type: 'text', required: true },
      { name: 'role', label: 'Jabatan', type: 'text' },
      { name: 'bio', label: 'Bio Singkat', type: 'textarea' },
      { name: 'photo', label: 'Foto', type: 'image', hint: 'Foto anggota tim (potret). Disarankan 900×1200 px (rasio 3:4), JPG/PNG/WEBP, maks 5MB.' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
  testimonials: {
    title: 'Testimoni',
    endpoint: 'testimonials',
    singular: 'Testimoni',
    thumb: 'photo',
    list: (it) => ({ title: it.client_name, sub: (it.quote || '').slice(0, 90) }),
    fields: [
      { name: 'client_name', label: 'Nama Klien', type: 'text', required: true },
      { name: 'role', label: 'Keterangan / Jabatan', type: 'text' },
      { name: 'quote', label: 'Isi Ulasan', type: 'textarea', required: true },
      { name: 'rating', label: 'Rating (1–5)', type: 'number' },
      { name: 'source', label: 'Sumber Ulasan', type: 'select', options: [['admin', 'Manual (admin)'], ['google', 'Google']] },
      { name: 'review_date', label: 'Tanggal Ulasan (mis. "2 bulan lalu")', type: 'text' },
      { name: 'source_url', label: 'Link Ulasan Google (opsional)', type: 'text' },
      { name: 'photo', label: 'Foto / Avatar (opsional)', type: 'image', hint: 'Foto/avatar klien. Disarankan 600×600 px (rasio 1:1), JPG/PNG/WEBP, maks 5MB.' },
      { name: 'is_draft', label: 'Tandai sebagai draf (belum disetujui)', type: 'checkbox' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
  clients: {
    title: 'Klien',
    endpoint: 'clients',
    singular: 'Klien',
    thumb: 'logo',
    list: (it) => ({ title: it.name, sub: '' }),
    fields: [
      { name: 'name', label: 'Nama Klien', type: 'text', required: true },
      { name: 'logo', label: 'Logo (opsional)', type: 'image', hint: 'Logo klien/mitra. Disarankan 400×200 px (rasio 2:1) latar transparan (PNG/SVG), maks 5MB.' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
  solutions: {
    title: 'Solusi Unggulan',
    endpoint: 'solutions',
    singular: 'Solusi',
    thumb: 'image',
    list: (it) => ({ title: it.title, sub: it.subtitle || '' }),
    fields: [
      { name: 'title', label: 'Nama Produk / Solusi', type: 'text', required: true },
      { name: 'subtitle', label: 'Deskripsi Singkat (tampil di daftar kiri)', type: 'text' },
      { name: 'detail', label: 'Detail (tampil di panel kanan)', type: 'textarea' },
      { name: 'image', label: 'Foto Utama (slide pertama, opsional)', type: 'image', hint: 'Tampil sebagai slide pertama carousel (rasio 16:10). Disarankan 1600×1000 px, JPG/PNG/WEBP, maks 5MB.' },
      { name: 'icon', label: 'Ikon', type: 'select', options: [['ticket', 'Tiket'], ['cart', 'Kasir / POS'], ['calendar', 'Kalender'], ['chart', 'Grafik / Laporan'], ['users', 'Pengguna / HR'], ['book', 'Buku / Sekolah'], ['globe', 'Globe / Web'], ['spark', 'Bintang / Unggulan'], ['default', 'Umum']] },
      { name: 'icon_image', label: 'Logo Ikon (opsional — ganti ikon dengan logo aplikasi)', type: 'image', hint: 'Ikon tampil di daftar & panel saat Foto Utama kosong. Disarankan PNG/SVG transparan 512×512 px (persegi), maks 5MB.' },
      { name: 'link_url', label: 'Tautan Tombol "Lihat detail" (opsional)', type: 'text', placeholder: '/produk-pos.html atau https://…' },
      { name: 'wa_message', label: 'Pesan WhatsApp (opsional)', type: 'text' },
      { name: 'is_active', label: 'Tampilkan di Beranda', type: 'checkbox' },
      { name: 'sort_order', label: 'Urutan', type: 'number' },
    ],
  },
};

async function renderCrud(table) {
  const schema = SCHEMAS[table];
  const { items } = await api(`/api/admin/${schema.endpoint}`);
  CACHE[table] = items;
  const rows = items.length
    ? items
        .map((it) => {
          const l = schema.list(it);
          let thumb = '';
          if (schema.thumb) {
            const src = it[schema.thumb];
            thumb = src ? `<img class="row-card__thumb" src="${esc(src)}" alt="" />` : `<div class="row-card__thumb">${esc((it.name || it.title || '?')[0])}</div>`;
          }
          let chips = '';
          if (table === 'projects' && Number(it.featured) === 1) chips += '<span class="chip chip--featured">Unggulan</span> ';
          if (table === 'testimonials') chips += Number(it.is_draft) ? '<span class="chip chip--draft">Draf</span>' : '<span class="chip chip--live">Tayang</span>';
          if (table === 'solutions') chips += Number(it.is_active) ? '<span class="chip chip--live">Tampil</span>' : '<span class="chip chip--draft">Disembunyikan</span>';
          return `
        <div class="row-card">
          ${thumb}
          <div class="row-card__main">
            <h4>${esc(l.title)} ${chips}</h4>
            <p>${esc(l.sub || '')}</p>
          </div>
          <div class="row-card__actions">
            ${table === 'projects' ? `<a class="btn-admin btn-outline btn-sm" href="/proyek.html?id=${it.id}" target="_blank" rel="noopener">Lihat</a>` : ''}
            <button class="btn-admin btn-outline btn-sm" data-edit="${it.id}">Edit</button>
            <button class="btn-admin btn-danger btn-sm" data-del="${it.id}">Hapus</button>
          </div>
        </div>`;
        })
        .join('')
    : `<div class="empty">Belum ada data. Klik “Tambah” untuk membuat.</div>`;

  content.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <div><h3>${esc(schema.title)}</h3><p>Kelola daftar ${esc(schema.title.toLowerCase())} yang tampil di website.</p></div>
        <button class="btn-admin btn-primary" id="addBtn">+ Tambah ${esc(schema.singular)}</button>
      </div>
      <div class="list">${rows}</div>
    </div>`;

  $('#addBtn').addEventListener('click', () => openEditor(table, null));
  content.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => {
      const item = items.find((x) => x.id === Number(b.dataset.edit));
      openEditor(table, item);
    })
  );
  content.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Hapus data ini? Tindakan tidak bisa dibatalkan.')) return;
      try {
        await api(`/api/admin/${schema.endpoint}/${b.dataset.del}`, { method: 'DELETE' });
        toast('Data dihapus.');
        renderCrud(table);
      } catch (ex) {
        toast(ex.message, 'error');
      }
    })
  );
}

function openEditor(table, item) {
  if (table === 'solutions') return openSolutionEditor(item);
  const schema = SCHEMAS[table];
  const isEdit = !!item;
  const val = (f) => (item ? item[f.name] : f.type === 'number' ? '' : '');

  const fieldsHtml = schema.fields
    .map((f) => {
      const v = item ? item[f.name] : '';
      if (f.type === 'textarea')
        return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.name}" rows="3">${esc(v || '')}</textarea></div>`;
      if (f.type === 'select')
        return `<div class="field"><label>${esc(f.label)}</label><select name="${f.name}">${f.options
          .map(([o, l]) => `<option value="${esc(o)}" ${String(v) === String(o) ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select></div>`;
      if (f.type === 'checkbox')
        return `<div class="field"><label style="display:flex;align-items:center;gap:10px;cursor:pointer;"><input type="checkbox" name="${f.name}" style="width:auto;" ${Number(v) === 1 ? 'checked' : ''}/> ${esc(f.label)}</label></div>`;
      if (f.type === 'image')
        return `<div class="field"><label>${esc(f.label)}</label>
          <input type="file" accept="image/*" data-upload="${f.name}" />
          <input type="hidden" name="${f.name}" value="${esc(v || '')}" />
          <div class="upload-preview">${v ? `<img src="${esc(v)}" alt="" id="prev_${f.name}" />` : `<img id="prev_${f.name}" style="display:none" />`}</div>
          <div class="field-hint">${esc(f.hint || 'Format: JPG, PNG, WEBP. Maks 5MB.')}</div>
        </div>`;
      return `<div class="field"><label>${esc(f.label)}</label><input name="${f.name}" type="${f.type}" value="${esc(v == null ? '' : v)}" placeholder="${esc(f.placeholder || '')}" /></div>`;
    })
    .join('');

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal">
      <div class="modal-head"><h3>${isEdit ? 'Edit' : 'Tambah'} ${esc(schema.singular)}</h3><button class="modal-close" aria-label="Tutup">&times;</button></div>
      <div class="modal-body"><form id="editorForm">${fieldsHtml}</form></div>
      <div class="modal-foot">
        <button class="btn-admin btn-outline" id="cancelBtn">Batal</button>
        <button class="btn-admin btn-primary" id="saveBtn">Simpan</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  $('#cancelBtn', overlay).addEventListener('click', close);
  overlay.addEventListener('click', (e) => e.target === overlay && close());

  // image uploads
  overlay.querySelectorAll('[data-upload]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const file = inp.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      try {
        const { url } = await api('/api/admin/upload', { method: 'POST', body: fd });
        const name = inp.dataset.upload;
        overlay.querySelector(`[name="${name}"]`).value = url;
        const prev = overlay.querySelector('#prev_' + name);
        prev.src = url;
        prev.style.display = 'block';
        toast('Gambar diunggah.');
      } catch (ex) {
        toast(ex.message, 'error');
      }
    });
  });

  $('#saveBtn', overlay).addEventListener('click', async () => {
    const form = $('#editorForm', overlay);
    const body = {};
    for (const f of schema.fields) {
      const el = form.querySelector(`[name="${f.name}"]`);
      if (!el) continue;
      if (f.type === 'checkbox') body[f.name] = el.checked ? 1 : 0;
      else if (f.type === 'number') body[f.name] = el.value === '' ? 0 : Number(el.value);
      else body[f.name] = el.value;
      if (f.required && (body[f.name] === '' || body[f.name] == null)) {
        toast(`${f.label} wajib diisi.`, 'error');
        return;
      }
    }
    try {
      if (isEdit) await api(`/api/admin/${schema.endpoint}/${item.id}`, { method: 'POST', body: JSON.stringify(body) });
      else await api(`/api/admin/${schema.endpoint}`, { method: 'POST', body: JSON.stringify(body) });
      toast('Data disimpan.');
      close();
      renderCrud(table);
    } catch (ex) {
      toast(ex.message, 'error');
    }
  });
}

/* ---------------- solutions (dengan galeri gambar) ---------------- */
async function openSolutionEditor(item) {
  const isEdit = !!item;
  const base = SCHEMAS.solutions;
  let images = [];
  if (isEdit) {
    const { items: all } = await api('/api/admin/solution_images');
    images = all.filter((g) => Number(g.solution_id) === Number(item.id)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }

  const fieldsHtml = base.fields
    .map((f) => {
      const v = item ? item[f.name] : '';
      if (f.type === 'textarea')
        return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.name}" rows="2">${esc(v || '')}</textarea></div>`;
      if (f.type === 'select')
        return `<div class="field"><label>${esc(f.label)}</label><select name="${f.name}">${f.options
          .map(([o, l]) => `<option value="${esc(o)}" ${String(v) === String(o) ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select></div>`;
      if (f.type === 'checkbox') {
        const checked = isEdit ? Number(v) === 1 : f.name === 'is_active';
        return `<div class="field"><label style="display:flex;align-items:center;gap:10px;cursor:pointer;"><input type="checkbox" name="${f.name}" style="width:auto;" ${checked ? 'checked' : ''}/> ${esc(f.label)}</label></div>`;
      }
      if (f.type === 'image')
        return `<div class="field"><label>${esc(f.label)}</label>
          <input type="file" accept="image/*" data-upload="${f.name}" />
          <input type="hidden" name="${f.name}" value="${esc(v || '')}" />
          <div class="upload-preview"><img id="prev_${f.name}" src="${esc(v || '')}" style="${v ? '' : 'display:none'}" alt="" /></div>
          <div class="field-hint">${esc(f.hint || 'Format: JPG, PNG, WEBP. Maks 5MB.')}</div></div>`;
      return `<div class="field"><label>${esc(f.label)}</label><input name="${f.name}" type="${f.type}" value="${esc(v == null ? '' : v)}" placeholder="${esc(f.placeholder || '')}" /></div>`;
    })
    .join('');

  const galRow = (g = {}) => `
    <div class="gal-row" data-gid="${g.id || ''}" style="display:grid;grid-template-columns:1.2fr 1fr auto;gap:10px;align-items:start;padding:12px;border:1px solid rgba(255,255,255,.12);border-radius:10px;margin-bottom:10px;">
      <div class="field"><label>Gambar</label>
        <input type="file" accept="image/*" data-galupload />
        <input type="hidden" class="g-image" value="${esc(g.image || '')}" />
        <div class="upload-preview"><img class="g-prev" src="${esc(g.image || '')}" style="${g.image ? '' : 'display:none'}" alt="" /></div>
        <div class="field-hint">Screenshot aplikasi (rasio 16:10). Disarankan 1600×1000 px, JPG/PNG/WEBP, maks 5MB.</div>
      </div>
      <div class="field"><label>Caption (opsional)</label><input class="g-cap" type="text" value="${esc(g.caption || '')}" placeholder="mis. Dashboard" /></div>
      <button type="button" class="btn-admin btn-danger btn-sm g-del">Hapus</button>
    </div>`;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width:660px;">
      <div class="modal-head"><h3>${isEdit ? 'Edit' : 'Tambah'} Solusi</h3><button class="modal-close" aria-label="Tutup">&times;</button></div>
      <div class="modal-body">
        <form id="solForm">${fieldsHtml}</form>
        <h4 class="settings-group__title" style="margin-top:22px;">Galeri Tampilan Aplikasi</h4>
        <div class="field-hint" style="margin-bottom:10px;">Foto Utama di atas = slide pertama. Tambahkan gambar lain untuk beberapa tampilan aplikasi. Maksimal 8 gambar total.</div>
        <div id="galList">${images.map((g) => galRow(g)).join('') || '<div class="field-hint" id="galEmpty">Belum ada gambar galeri.</div>'}</div>
        <button type="button" class="btn-admin btn-dark btn-sm" id="addGal">+ Tambah Gambar</button>
      </div>
      <div class="modal-foot">
        <button class="btn-admin btn-outline" id="cancelBtn">Batal</button>
        <button class="btn-admin btn-primary" id="saveBtn">Simpan</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  mountUploads(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  $('#cancelBtn', overlay).addEventListener('click', close);
  overlay.addEventListener('click', (e) => e.target === overlay && close());

  const galList = $('#galList', overlay);
  const bindGal = (row) => {
    row.querySelector('.g-del').addEventListener('click', () => row.remove());
    const inp = row.querySelector('[data-galupload]');
    inp.addEventListener('change', async () => {
      const file = inp.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      try {
        const { url } = await api('/api/admin/upload', { method: 'POST', body: fd });
        row.querySelector('.g-image').value = url;
        const prev = row.querySelector('.g-prev');
        prev.src = url;
        prev.style.display = 'block';
        toast('Gambar diunggah.');
      } catch (ex) {
        toast(ex.message, 'error');
      }
    });
  };
  galList.querySelectorAll('.gal-row').forEach(bindGal);
  $('#addGal', overlay).addEventListener('click', () => {
    const empty = $('#galEmpty', overlay);
    if (empty) empty.remove();
    const wrap = document.createElement('div');
    wrap.innerHTML = galRow({});
    const row = wrap.firstElementChild;
    galList.appendChild(row);
    bindGal(row);
  });

  $('#saveBtn', overlay).addEventListener('click', async () => {
    const form = $('#solForm', overlay);
    const body = {};
    for (const f of base.fields) {
      const el = form.querySelector(`[name="${f.name}"]`);
      if (!el) continue;
      if (f.type === 'checkbox') body[f.name] = el.checked ? 1 : 0;
      else if (f.type === 'number') body[f.name] = el.value === '' ? 0 : Number(el.value);
      else body[f.name] = el.value;
      if (f.required && (body[f.name] === '' || body[f.name] == null)) {
        toast(`${f.label} wajib diisi.`, 'error');
        return;
      }
    }
    try {
      let sid;
      if (isEdit) {
        await api(`/api/admin/solutions/${item.id}`, { method: 'POST', body: JSON.stringify(body) });
        sid = item.id;
      } else {
        const r = await api('/api/admin/solutions', { method: 'POST', body: JSON.stringify(body) });
        sid = r.id;
      }
      // reconcile gallery images
      const rows = Array.from(galList.querySelectorAll('.gal-row'));
      const kept = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const image = row.querySelector('.g-image').value.trim();
        const caption = row.querySelector('.g-cap').value.trim();
        if (!image) continue;
        const gid = row.dataset.gid;
        if (gid) {
          await api(`/api/admin/solution_images/${gid}`, { method: 'POST', body: JSON.stringify({ image, caption, sort_order: i + 1 }) });
          kept.push(Number(gid));
        } else {
          await api('/api/admin/solution_images', { method: 'POST', body: JSON.stringify({ solution_id: sid, image, caption, sort_order: i + 1 }) });
        }
      }
      for (const g of images) {
        if (!kept.includes(Number(g.id))) await api(`/api/admin/solution_images/${g.id}`, { method: 'DELETE' });
      }
      toast('Solusi disimpan.');
      close();
      renderCrud('solutions');
    } catch (ex) {
      toast(ex.message, 'error');
    }
  });
}

/* ---------------- products ---------------- */
const PRODUCT_FIELDS = [
  { name: 'name', label: 'Nama Produk', type: 'text', required: true },
  { name: 'accent', label: 'Kata Aksen di Judul (huruf yang diberi garis oranye, mis. POS)', type: 'text' },
  { name: 'tagline', label: 'Subjudul Hero', type: 'textarea' },
  { name: 'eyebrow', label: 'Label Kecil Section Fitur', type: 'text' },
  { name: 'feature_title', label: 'Judul Section Fitur', type: 'text' },
  { name: 'cta_title', label: 'CTA — Judul', type: 'text' },
  { name: 'cta_lead', label: 'CTA — Deskripsi', type: 'text' },
  { name: 'wa_message', label: 'Pesan WhatsApp', type: 'text' },
  { name: 'image', label: 'Gambar Produk (opsional)', type: 'image', hint: 'Tampil sebagai hero halaman produk. Disarankan 1600×1000 px (rasio 16:10), JPG/PNG/WEBP, maks 5MB.' },
  { name: 'card_description', label: 'Deskripsi Kartu di Halaman Layanan', type: 'textarea' },
  { name: 'sort_order', label: 'Urutan', type: 'number' },
];

async function renderProducts() {
  const { items } = await api('/api/admin/products');
  CACHE.products = items;
  const rows = items.length
    ? items
        .map(
          (p) => `
      <div class="row-card">
        <div class="row-card__thumb">${esc((p.name || '?')[0])}</div>
        <div class="row-card__main">
          <h4>${esc(p.name)}</h4>
          <p>${esc(p.card_description || p.tagline || '')}</p>
        </div>
        <div class="row-card__actions">
          <a class="btn-admin btn-outline btn-sm" href="/produk-${esc(p.slug)}.html" target="_blank" rel="noopener">Lihat</a>
          <button class="btn-admin btn-outline btn-sm" data-edit="${p.id}">Edit</button>
        </div>
      </div>`
        )
        .join('')
    : '<div class="empty">Belum ada produk.</div>';

  content.innerHTML = `
    <div class="panel">
      <div class="panel-head"><div><h3>Produk</h3><p>Kelola konten halaman produk (POS, HRIS, WENATA) dan daftar fiturnya.</p></div></div>
      <div class="list">${rows}</div>
    </div>`;
  content.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openProductEditor(items.find((x) => x.id === Number(b.dataset.edit))))
  );
}

async function openProductEditor(product) {
  if (!product) return;
  const { items: allFeatures } = await api('/api/admin/product_features');
  const features = allFeatures.filter((f) => Number(f.product_id) === Number(product.id)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  const fieldsHtml = PRODUCT_FIELDS.map((f) => {
    const v = product[f.name];
    if (f.type === 'image')
      return `<div class="field"><label>${esc(f.label)}</label>
        <input type="file" accept="image/*" data-upload="${f.name}" />
        <input type="hidden" name="${f.name}" value="${esc(v || '')}" />
        <div class="upload-preview"><img id="prev_${f.name}" src="${esc(v || '')}" style="${v ? '' : 'display:none'}" alt="" /></div>
        <div class="field-hint">${esc(f.hint || 'Format: JPG, PNG, WEBP. Maks 5MB.')}</div></div>`;
    if (f.type === 'textarea')
      return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.name}" rows="2">${esc(v || '')}</textarea></div>`;
    return `<div class="field"><label>${esc(f.label)}</label><input name="${f.name}" type="${f.type}" value="${esc(v == null ? '' : v)}" /></div>`;
  }).join('');

  const featureRowHtml = (feat = {}) => `
    <div class="feature-row" data-fid="${feat.id || ''}">
      <div class="field"><label>Judul Fitur</label><input class="f-title" type="text" value="${esc(feat.title || '')}" /></div>
      <div class="field"><label>Deskripsi</label><textarea class="f-desc" rows="2">${esc(feat.description || '')}</textarea></div>
      <button type="button" class="btn-admin btn-danger btn-sm f-del">Hapus</button>
    </div>`;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width:640px;">
      <div class="modal-head"><h3>Edit ${esc(product.name)}</h3><button class="modal-close" aria-label="Tutup">&times;</button></div>
      <div class="modal-body">
        <form id="prodForm">${fieldsHtml}</form>
        <h4 class="settings-group__title" style="margin-top:22px;">Fitur</h4>
        <div id="featList">${features.map((f) => featureRowHtml(f)).join('') || '<div class="field-hint">Belum ada fitur.</div>'}</div>
        <button type="button" class="btn-admin btn-dark btn-sm" id="addFeature">+ Tambah Fitur</button>
      </div>
      <div class="modal-foot">
        <button class="btn-admin btn-outline" id="cancelBtn">Batal</button>
        <button class="btn-admin btn-primary" id="saveBtn">Simpan</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  mountUploads(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  $('#cancelBtn', overlay).addEventListener('click', close);
  overlay.addEventListener('click', (e) => e.target === overlay && close());

  const featList = $('#featList', overlay);
  const bindDel = (row) => row.querySelector('.f-del').addEventListener('click', () => row.remove());
  featList.querySelectorAll('.feature-row').forEach(bindDel);
  $('#addFeature', overlay).addEventListener('click', () => {
    if (featList.querySelector('.field-hint')) featList.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.innerHTML = featureRowHtml({});
    const row = wrap.firstElementChild;
    featList.appendChild(row);
    bindDel(row);
  });

  $('#saveBtn', overlay).addEventListener('click', async () => {
    const form = $('#prodForm', overlay);
    const body = {};
    for (const f of PRODUCT_FIELDS) {
      const el = form.querySelector(`[name="${f.name}"]`);
      if (!el) continue;
      body[f.name] = f.type === 'number' ? (el.value === '' ? 0 : Number(el.value)) : el.value;
      if (f.required && !body[f.name]) {
        toast(`${f.label} wajib diisi.`, 'error');
        return;
      }
    }
    try {
      // save product fields
      await api(`/api/admin/products/${product.id}`, { method: 'POST', body: JSON.stringify(body) });
      // reconcile features: update existing, insert new, delete removed
      const rows = Array.from(featList.querySelectorAll('.feature-row'));
      const keptIds = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const title = row.querySelector('.f-title').value.trim();
        const description = row.querySelector('.f-desc').value.trim();
        if (!title) continue;
        const fid = row.dataset.fid;
        if (fid) {
          await api(`/api/admin/product_features/${fid}`, { method: 'POST', body: JSON.stringify({ title, description, sort_order: i + 1 }) });
          keptIds.push(Number(fid));
        } else {
          await api('/api/admin/product_features', {
            method: 'POST',
            body: JSON.stringify({ product_id: product.id, title, description, sort_order: i + 1 }),
          });
        }
      }
      // delete features removed in UI
      for (const f of features) {
        if (!keptIds.includes(Number(f.id))) await api(`/api/admin/product_features/${f.id}`, { method: 'DELETE' });
      }
      toast('Produk disimpan.');
      close();
      renderProducts();
    } catch (ex) {
      toast(ex.message, 'error');
    }
  });
}

/* ---------------- messages ---------------- */
async function renderMessages() {
  const { messages } = await api('/api/admin/messages');
  const unread = messages.filter((m) => !m.is_read).length;
  updateBadge(unread);
  content.innerHTML = `
    <div class="panel">
      <div class="panel-head"><div><h3>Pesan Masuk</h3><p>Pesan dari formulir kontak website.</p></div></div>
      <div class="messages-list">
        ${
          messages.length
            ? messages
                .map(
                  (m) => `
          <div class="msg-card ${m.is_read ? '' : 'unread'}">
            <div class="msg-card__head">
              <div><b>${esc(m.name)}</b><div class="msg-card__meta">${esc(m.email || '-')} ${m.phone ? ' • ' + esc(m.phone) : ''} • ${esc(m.created_at)}</div></div>
              ${m.is_read ? '' : '<span class="chip chip--draft">Baru</span>'}
            </div>
            <p>${esc(m.message)}</p>
            <div class="msg-card__actions">
              ${m.is_read ? '' : `<button class="btn-admin btn-outline btn-sm" data-read="${m.id}">Tandai dibaca</button>`}
              <button class="btn-admin btn-danger btn-sm" data-mdel="${m.id}">Hapus</button>
            </div>
          </div>`
                )
                .join('')
            : '<div class="empty">Belum ada pesan.</div>'
        }
      </div>
    </div>`;

  content.querySelectorAll('[data-read]').forEach((b) =>
    b.addEventListener('click', async () => {
      await api('/api/admin/messages/read', { method: 'POST', body: JSON.stringify({ id: Number(b.dataset.read) }) });
      renderMessages();
    })
  );
  content.querySelectorAll('[data-mdel]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Hapus pesan ini?')) return;
      await api('/api/admin/messages/delete', { method: 'POST', body: JSON.stringify({ id: Number(b.dataset.mdel) }) });
      toast('Pesan dihapus.');
      renderMessages();
    })
  );
}

function updateBadge(n) {
  const b = $('#msgBadge');
  if (!b) return;
  if (n > 0) {
    b.textContent = n;
    b.hidden = false;
  } else b.hidden = true;
}
async function loadMessagesBadge() {
  try {
    const { messages } = await api('/api/admin/messages');
    updateBadge(messages.filter((m) => !m.is_read).length);
  } catch {}
}

/* ---------------- boot ---------------- */
(async function boot() {
  try {
    const me = await api('/api/admin/me');
    showApp(me.username);
  } catch {
    showLogin();
  }
})();

// expose navigate for inline handlers
window.navigate = navigate;
