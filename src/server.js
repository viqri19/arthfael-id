'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { db, verifyPassword, hashPassword } = require('./db');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  (() => {
    // persist a secret so sessions survive restarts
    const p = path.join(__dirname, '..', 'data', '.session_secret');
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    const s = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(p, s);
    return s;
  })();

const MAX_UPLOAD = 5 * 1024 * 1024; // 5MB
const SESSION_TTL = 1000 * 60 * 60 * 8; // 8 hours

// ---------------------------------------------------------------- sessions
function sign(data) {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function unsign(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  raw.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > -1) out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
  });
  return out;
}
function getSession(req) {
  return unsign(parseCookies(req).sid);
}

// ---------------------------------------------------------------- http utils
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://www.youtube.com https://www.youtube-nocookie.com https://s.ytimg.com; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com; connect-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; frame-ancestors 'self'"
  );
}
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function isHttps(req) {
  return (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || req.socket.encrypted;
}

// ---------------------------------------------------------------- multipart
function parseMultipart(buffer, boundary) {
  const result = { fields: {}, files: [] };
  const delimiter = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(delimiter);
  if (start === -1) return result;
  start += delimiter.length;
  while (start < buffer.length) {
    // after boundary expect \r\n
    if (buffer[start] === 0x0d && buffer[start + 1] === 0x0a) start += 2;
    else if (buffer[start] === 0x2d && buffer[start + 1] === 0x2d) break; // closing --
    const headerEnd = buffer.indexOf('\r\n\r\n', start);
    if (headerEnd === -1) break;
    const headerText = buffer.slice(start, headerEnd).toString('utf8');
    const bodyStart = headerEnd + 4;
    let next = buffer.indexOf(delimiter, bodyStart);
    if (next === -1) next = buffer.length;
    let bodyEnd = next;
    // strip trailing \r\n before boundary
    if (buffer[bodyEnd - 2] === 0x0d && buffer[bodyEnd - 1] === 0x0a) bodyEnd -= 2;
    const body = buffer.slice(bodyStart, bodyEnd);
    const nameMatch = /name="([^"]*)"/i.exec(headerText);
    const fileMatch = /filename="([^"]*)"/i.exec(headerText);
    const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headerText);
    if (nameMatch) {
      if (fileMatch) {
        result.files.push({
          field: nameMatch[1],
          filename: fileMatch[1],
          contentType: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
          data: body,
        });
      } else {
        result.fields[nameMatch[1]] = body.toString('utf8');
      }
    }
    start = next + delimiter.length;
  }
  return result;
}

// ---------------------------------------------------------------- static
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
// cache buffer terkompresi (key: path+mtime+enc) agar tidak kompres ulang tiap request
const compressCache = new Map();
function cacheGet(k) { return compressCache.get(k); }
function cacheSet(k, v) {
  if (compressCache.size > 120) compressCache.clear();
  compressCache.set(k, v);
}
function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel === '/admin') rel = '/admin.html';
  // prevent path traversal
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const compressible = ['.html', '.css', '.js', '.json', '.svg', '.xml', '.txt', '.map'].includes(ext);
    const isAsset = /^\/(assets|uploads)\//.test(rel);
    const cache = ext === '.html' ? 'no-cache' : (isAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    const headers = { 'Content-Type': type, 'Cache-Control': cache };

    if (!compressible) {
      res.writeHead(200, headers);
      return fs.createReadStream(filePath).pipe(res);
    }

    const ae = String(req.headers['accept-encoding'] || '');
    const enc = /\bbr\b/.test(ae) ? 'br' : (/\bgzip\b/.test(ae) ? 'gzip' : '');
    headers['Vary'] = 'Accept-Encoding';
    if (!enc) {
      res.writeHead(200, headers);
      return fs.createReadStream(filePath).pipe(res);
    }

    const key = `${filePath}:${stat.mtimeMs}:${enc}`;
    const cached = cacheGet(key);
    if (cached) {
      headers['Content-Encoding'] = enc;
      headers['Content-Length'] = cached.length;
      res.writeHead(200, headers);
      return res.end(cached);
    }
    fs.readFile(filePath, (e2, buf) => {
      if (e2) { res.writeHead(500); return res.end('500'); }
      const done = (out) => {
        cacheSet(key, out);
        headers['Content-Encoding'] = enc;
        headers['Content-Length'] = out.length;
        res.writeHead(200, headers);
        res.end(out);
      };
      if (enc === 'br') {
        zlib.brotliCompress(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }, (eb, out) => done(eb ? buf : out));
      } else {
        zlib.gzip(buf, { level: 9 }, (eg, out) => done(eg ? buf : out));
      }
    });
  });
}

// ---------------------------------------------------------------- rate limit
const loginAttempts = new Map();
function loginRateLimited(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { count: 0, first: now };
  if (now - rec.first > 15 * 60 * 1000) {
    loginAttempts.set(ip, { count: 0, first: now });
    return false;
  }
  return rec.count >= 8;
}
function recordLoginFail(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { count: 0, first: now };
  rec.count += 1;
  loginAttempts.set(ip, rec);
}
function clearLogin(ip) {
  loginAttempts.delete(ip);
}

// ---------------------------------------------------------------- data access
function getSettings(publicOnly) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  rows.forEach((r) => (obj[r.key] = r.value));
  return obj;
}
function list(table, orderBy = 'sort_order, id') {
  return db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all();
}
// Public reads must not leak unapproved testimonials (is_draft = 1).
function listPublic(table) {
  if (table === 'testimonials') {
    const rows = db.prepare(`SELECT * FROM ${table} WHERE is_draft = 0`).all();
    const byOrder = (a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || a.id - b.id;
    // Testimoni admin diprioritaskan & tampil lebih dulu.
    const admin = rows.filter((r) => (r.source || 'admin') !== 'google').sort(byOrder);
    // Ulasan Google: hanya rating 3-5, diurutkan rating tertinggi dulu (5 paling depan).
    const google = rows
      .filter((r) => (r.source || 'admin') === 'google')
      .filter((r) => { const rt = Number(r.rating) || 0; return rt >= 3 && rt <= 5; })
      .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || byOrder(a, b));
    // Total maksimal 8: admin diambil dulu, sisa slot diisi Google.
    const MAX = 8;
    const picked = admin.slice(0, MAX);
    const remaining = Math.max(0, MAX - picked.length);
    return picked.concat(google.slice(0, remaining));
  }
  if (table === 'solutions') {
    // Solusi unggulan Beranda: hanya yang aktif, urut sort_order, maksimal 6.
    const rows = db
      .prepare('SELECT * FROM solutions WHERE is_active = 1 ORDER BY sort_order, id')
      .all();
    return rows.slice(0, 6);
  }
  return list(table);
}

const PUBLIC_TABLES = ['services', 'projects', 'team', 'testimonials', 'clients', 'products', 'product_features', 'solutions', 'solution_images'];
const ADMIN_TABLES = {
  services: ['title', 'description', 'icon', 'image', 'icon_image', 'sort_order'],
  projects: ['title', 'category', 'description', 'url', 'image', 'featured', 'sort_order'],
  team: ['name', 'role', 'bio', 'photo', 'sort_order'],
  testimonials: ['client_name', 'role', 'quote', 'rating', 'is_draft', 'sort_order', 'source', 'source_url', 'photo', 'review_date'],
  clients: ['name', 'logo', 'sort_order'],
  products: ['slug', 'name', 'accent', 'tagline', 'eyebrow', 'feature_title', 'cta_title', 'cta_lead', 'wa_message', 'image', 'card_description', 'sort_order'],
  product_features: ['product_id', 'title', 'description', 'sort_order'],
  solutions: ['title', 'subtitle', 'detail', 'image', 'icon', 'icon_image', 'link_url', 'wa_message', 'sort_order', 'is_active'],
  solution_images: ['solution_id', 'image', 'caption', 'sort_order'],
};

// ---------------------------------------------------------------- api
async function handleApi(req, res, urlPath) {
  const method = req.method;
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const session = getSession(req);

  // ---- public content
  if (method === 'GET' && urlPath === '/api/content') {
    const data = { settings: getSettings(true) };
    PUBLIC_TABLES.forEach((t) => (data[t] = listPublic(t)));
    return sendJson(res, 200, data);
  }

  // ---- contact form
  if (method === 'POST' && urlPath === '/api/contact') {
    try {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const phone = String(body.phone || '').trim();
      const message = String(body.message || '').trim();
      if (!name || !message) return sendJson(res, 400, { error: 'Nama dan pesan wajib diisi.' });
      db.prepare('INSERT INTO messages (name, email, phone, message) VALUES (?, ?, ?, ?)')
        .run(name, email, phone, message);
      return sendJson(res, 201, { ok: true });
    } catch {
      return sendJson(res, 400, { error: 'Permintaan tidak valid.' });
    }
  }

  // ---- auth
  if (method === 'POST' && urlPath === '/api/admin/login') {
    if (loginRateLimited(ip)) return sendJson(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
    try {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(body.username || ''));
      if (!user || !verifyPassword(String(body.password || ''), user.password_hash)) {
        recordLoginFail(ip);
        return sendJson(res, 401, { error: 'Username atau password salah.' });
      }
      clearLogin(ip);
      const token = sign({ uid: user.id, username: user.username, exp: Date.now() + SESSION_TTL });
      const secure = isHttps(req) ? '; Secure' : '';
      res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}`);
      return sendJson(res, 200, { ok: true, username: user.username });
    } catch {
      return sendJson(res, 400, { error: 'Permintaan tidak valid.' });
    }
  }

  if (method === 'POST' && urlPath === '/api/admin/logout') {
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return sendJson(res, 200, { ok: true });
  }

  // ---- everything below requires auth
  if (urlPath.startsWith('/api/admin/')) {
    if (!session) return sendJson(res, 401, { error: 'Tidak terautentikasi.' });
    // origin check for state-changing requests
    if (method !== 'GET') {
      const origin = req.headers.origin;
      if (origin) {
        try {
          const oHost = new URL(origin).host;
          if (oHost !== req.headers.host) return sendJson(res, 403, { error: 'Origin tidak valid.' });
        } catch {
          return sendJson(res, 403, { error: 'Origin tidak valid.' });
        }
      }
    }

    if (method === 'GET' && urlPath === '/api/admin/me') {
      return sendJson(res, 200, { username: session.username });
    }

    if (method === 'POST' && urlPath === '/api/admin/password') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.uid);
      if (!user || !verifyPassword(String(body.current || ''), user.password_hash)) {
        return sendJson(res, 400, { error: 'Password saat ini salah.' });
      }
      if (!body.next || String(body.next).length < 6) {
        return sendJson(res, 400, { error: 'Password baru minimal 6 karakter.' });
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(body.next)), user.id);
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && urlPath === '/api/admin/messages') {
      return sendJson(res, 200, { messages: db.prepare('SELECT * FROM messages ORDER BY id DESC').all() });
    }
    if (method === 'POST' && urlPath === '/api/admin/messages/read') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(Number(body.id));
      return sendJson(res, 200, { ok: true });
    }
    if (method === 'POST' && urlPath === '/api/admin/messages/delete') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      db.prepare('DELETE FROM messages WHERE id = ?').run(Number(body.id));
      return sendJson(res, 200, { ok: true });
    }

    // settings
    if (method === 'POST' && urlPath === '/api/admin/settings') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      const upsert = db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      );
      const allowed = [
        'site_name', 'company_name', 'tagline', 'hero_eyebrow', 'hero_title', 'hero_subtitle',
        'about', 'vision', 'mission', 'address', 'phone', 'whatsapp', 'email', 'instagram', 'maps_query', 'video_id',
        'hero_image', 'about_image', 'video_poster', 'footer_tagline', 'footer_copyright',
        'hero_image_shape', 'hero_image_size', 'hero_image_fit', 'video_size', 'about_image_2',
        'home_hero_line1', 'home_hero_line2', 'home_about_eyebrow', 'home_about_title',
        'home_offer_eyebrow', 'home_offer_title', 'home_feature_eyebrow', 'home_feature_title', 'home_feature_desc',
        'home_team_eyebrow', 'home_team_title', 'home_contact_eyebrow', 'home_contact_title', 'home_contact_lead',
        'layanan_hero_eyebrow', 'layanan_hero_title', 'layanan_hero_lead',
        'layanan_pillar_eyebrow', 'layanan_pillar_title', 'layanan_services_eyebrow', 'layanan_services_title',
        'layanan_products_eyebrow', 'layanan_products_title', 'layanan_cta_title', 'layanan_cta_lead',
        'portofolio_hero_title', 'portofolio_hero_lead',
        'tentang_hero_eyebrow', 'tentang_hero_title', 'tentang_visi_eyebrow', 'tentang_visi_title',
        'tentang_team_eyebrow', 'tentang_team_title', 'tentang_cta_title', 'tentang_cta_lead',
        'kontak_hero_eyebrow', 'kontak_hero_title', 'kontak_hero_lead', 'kontak_info_eyebrow',
        'kontak_map_eyebrow', 'kontak_map_title',
        'proyek_cta_title', 'proyek_cta_lead', 'proyek_others_eyebrow', 'proyek_others_title',
      ];
      for (const k of allowed) if (k in body) upsert.run(k, String(body[k]));
      return sendJson(res, 200, { ok: true });
    }

    // upload
    if (method === 'POST' && urlPath === '/api/admin/upload') {
      const ct = req.headers['content-type'] || '';
      if (!ct.startsWith('multipart/form-data')) return sendJson(res, 400, { error: 'Format tidak didukung.' });
      const boundary = /boundary=(.+)$/.exec(ct)[1];
      const buf = await readBody(req, MAX_UPLOAD + 1024 * 64);
      const { files } = parseMultipart(buf, boundary);
      const file = files[0];
      if (!file) return sendJson(res, 400, { error: 'Tidak ada file.' });
      const ext = path.extname(file.filename).toLowerCase();
      const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];
      if (!allowed.includes(ext)) return sendJson(res, 400, { error: 'Tipe file tidak diizinkan.' });
      const folder = /^image\//.test(file.contentType) ? 'uploads' : 'uploads';
      const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const destDir = path.join(PUBLIC_DIR, folder);
      fs.mkdirSync(destDir, { recursive: true });
      fs.writeFileSync(path.join(destDir, safeName), file.data);
      return sendJson(res, 201, { url: `/${folder}/${safeName}` });
    }

    // generic CRUD: /api/admin/<table>
    const crudMatch = /^\/api\/admin\/(services|projects|team|testimonials|clients|products|product_features|solutions|solution_images)(?:\/(\d+))?$/.exec(urlPath);
    if (crudMatch) {
      const table = crudMatch[1];
      const id = crudMatch[2] ? Number(crudMatch[2]) : null;
      const cols = ADMIN_TABLES[table];

      if (method === 'GET') {
        return sendJson(res, 200, { items: list(table) });
      }
      if (method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        if (id) {
          const fields = cols.filter((c) => c in body);
          if (!fields.length) return sendJson(res, 400, { error: 'Tidak ada data.' });
          const setSql = fields.map((c) => `${c} = ?`).join(', ');
          db.prepare(`UPDATE ${table} SET ${setSql} WHERE id = ?`).run(...fields.map((c) => body[c]), id);
          return sendJson(res, 200, { ok: true });
        }
        const fields = cols.filter((c) => c in body);
        const placeholders = fields.map(() => '?').join(', ');
        const info = db.prepare(`INSERT INTO ${table} (${fields.join(', ')}) VALUES (${placeholders})`)
          .run(...fields.map((c) => body[c]));
        return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
      }
      if (method === 'DELETE' && id) {
        db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
  }

  return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
}

// ---------------------------------------------------------------- server
const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const urlPath = req.url.split('?')[0];
  try {
    if (urlPath.startsWith('/api/')) return await handleApi(req, res, urlPath);
    return serveStatic(req, res, req.url);
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: 'File terlalu besar (maks 5MB).' });
    console.error(err);
    return sendJson(res, 500, { error: 'Terjadi kesalahan server.' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  ARTHFAEL.ID berjalan di http://localhost:${PORT}`);
  console.log(`  Panel admin:  http://localhost:${PORT}/admin\n`);
});
