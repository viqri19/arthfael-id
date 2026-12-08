'use strict';
/*
 * ============================================================================
 *  GERBANG KUALITAS ARTHFAEL.ID
 * ============================================================================
 *  Wajib dijalankan SETIAP SELESAI mengubah halaman apa pun:
 *      node tools/qa.js            (semua halaman)
 *      node tools/qa.js index      (satu halaman saja)
 *
 *  Skrip ini menjaga aturan di docs/riset-dan-brainstorming.md:
 *   1. Satu file per halaman  -> tidak boleh ada <link rel=stylesheet> lokal.
 *   2. Tidak ada tautan rusak -> semua href/src internal harus ada file-nya.
 *   3. Tidak ada konten rekaan-> placeholder/tautan bohong dideteksi.
 *   4. Data admin tere-render -> elemen target harus terisi.
 *   5. Animasi aman           -> reduced motion & JS mati konten tetap tampil.
 *   6. Responsif              -> tidak boleh overflow horizontal.
 *   7. Bersih                 -> tanpa error console & tanpa aset 404.
 *
 *  Semua pemeriksaan harus LULUS sebelum pekerjaan dinyatakan selesai.
 * ============================================================================
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const BASE = process.env.QA_BASE || 'http://localhost:3000';
const PORT = Number(process.env.QA_PORT || 9700);
const CHROME = process.env.QA_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

/* ------------------------------------------------------------------ config */
/* halaman = file html publik (admin.html dikecualikan: memang multi-file)   */
const PAGES = [
  {
    file: 'index.html',
    url: '/',
    /* elemen yang harus terisi dari /api/content */
    expect: [
      ['#heroStats .stat', 1, 'statistik hero dari data admin'],
      ['#workGrid .pf', 5, 'kartu portofolio'],
      ['#filters .filter-btn', 2, 'tombol filter kategori'],
      ['#offerList .offer__single', 1, 'layanan dari admin'],
      ['#teamGrid .member', 1, 'anggota tim'],
      ['#clientTrack span', 2, 'marquee klien'],
      ['#showreel[data-video]', 1, 'video company profile terhubung pengaturan'],
      ['#solutionList .feature-item', 1, 'daftar solusi unggulan'],
      ['#solDetailTitle', 1, 'judul detail solusi'],
    ],
    /* interaksi yang harus berfungsi */
    actions: [
      {
        name: 'Filter kategori memunculkan ulang kartu',
        steps: async ({ val }) => {
          const before = await val(`document.querySelectorAll('#workGrid .pf:not(.pf--alt)').length`);
          const cats = await val(`[...document.querySelectorAll('#filters .filter-btn')].map(b=>b.dataset.cat)`);
          const other = cats.find((c) => c !== 'Semua');
          if (!other) return { ok: false, detail: 'tidak ada kategori kedua' };
          await val(`document.querySelector('#filters .filter-btn[data-cat="${other}"]').click()`);
          await sleep(500);
          const during = await val(`document.querySelectorAll('#workGrid .pf:not(.pf--alt)').length`);
          await val(`document.querySelector('#filters .filter-btn[data-cat="Semua"]').click()`);
          await sleep(500);
          const after = await val(`document.querySelectorAll('#workGrid .pf:not(.pf--alt)').length`);
          const ok = during > 0 && during < before && after === before;
          return { ok, detail: `${before} -> ${during} (${other}) -> ${after}` };
        },
      },
      {
        name: 'Video memutar embed sesuai video_id pengaturan',
        steps: async ({ val }) => {
          const expected = await val(`(async function(){var c=await (await fetch('/api/content')).json();return String((c.settings||{}).video_id||'');})()`);
          await val(`document.getElementById('showreel').click()`);
          await sleep(1200);
          const src = await val(`document.querySelector('#showreel iframe')?.src || ''`);
          const m = src.match(/\/embed\/([\w-]+)/);
          const ok = !!expected && !!m && m[1] === expected;
          return { ok, detail: `embed=${m ? m[1] : '-'} settings=${expected}` };
        },
      },
      {
        name: 'Teks section & gambar Beranda mengikuti pengaturan admin',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var c=await (await fetch('/api/content')).json();
            var s=c.settings||{};
            var t=document.querySelector('[data-htxt="home_about_title"]');
            var wantTitle=String(s.home_about_title||'').replace(/\\*/g,'').replace(/\\s+/g,' ').trim();
            var gotTitle=t?t.textContent.replace(/\\s+/g,' ').trim():'';
            var ft=document.querySelector('[data-txt="footer_tagline"]');
            var footerOk=ft?ft.textContent===String(s.footer_tagline||''):false;
            var hi=document.querySelector('#heroImg');
            var imgOk=hi?hi.getAttribute('src')===String(s.hero_image||''):false;
            return JSON.stringify({wantTitle:wantTitle,gotTitle:gotTitle,footerOk:footerOk,imgOk:imgOk});
          })()`);
          const o = JSON.parse(r || '{}');
          return { ok: !!o.wantTitle && o.gotTitle === o.wantTitle && o.footerOk && o.imgOk, detail: r };
        },
      },
      {
        name: 'Klik solusi unggulan mengganti panel detail kanan',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var btns=document.querySelectorAll('#solutionList .feature-item');
            if(btns.length<2) return JSON.stringify({ok:false,why:'butuh >=2 solusi',n:btns.length});
            var titleEl=document.querySelector('#solDetailTitle'), textEl=document.querySelector('#solDetailText');
            var t0=(titleEl.textContent||'').trim(), x0=(textEl.textContent||'').trim();
            btns[1].click(); await new Promise(function(z){setTimeout(z,250);});
            var t1=(titleEl.textContent||'').trim(), x1=(textEl.textContent||'').trim();
            var active=document.querySelectorAll('#solutionList .feature-item.is-active').length;
            var ok=t1.length>0 && t1!==t0 && x1!==x0 && active===1;
            return JSON.stringify({ok:ok,from:t0,to:t1,active:active});
          })()`);
          const o = JSON.parse(r || '{}');
          return { ok: !!o.ok, detail: r };
        },
      },
      {
        name: 'Carousel galeri solusi berganti gambar',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var first=document.querySelector('#solutionList .feature-item');
            if(first){first.click();await new Promise(function(z){setTimeout(z,250);});}
            var slides=document.querySelectorAll('#solCarousel .sol-slide');
            var dots=document.querySelectorAll('#solDots .sol-dot');
            if(slides.length<2) return JSON.stringify({ok:false,why:'butuh >=2 slide',slides:slides.length});
            function activeSrc(){var a=document.querySelector('#solCarousel .sol-slide.is-active');return a?a.getAttribute('src'):'';}
            var s0=activeSrc();
            var next=document.querySelector('#solNext'); if(next)next.click();
            await new Promise(function(z){setTimeout(z,300);});
            var s1=activeSrc();
            var d=document.querySelectorAll('#solDots .sol-dot'); if(d.length){d[d.length-1].click();}
            await new Promise(function(z){setTimeout(z,300);});
            var s2=activeSrc();
            var activeDots=document.querySelectorAll('#solDots .sol-dot.is-active').length;
            var activeSlides=document.querySelectorAll('#solCarousel .sol-slide.is-active').length;
            var ok = slides.length>=2 && !!s0 && !!s1 && s0!==s1 && activeDots===1 && activeSlides===1;
            return JSON.stringify({ok:ok,slides:slides.length,dots:dots.length,s0:s0,s1:s1,s2:s2,activeDots:activeDots});
          })()`);
          const o = JSON.parse(r || '{}');
          return { ok: !!o.ok, detail: r };
        },
      },
    ],
  },
  {
    file: 'layanan.html',
    url: '/layanan.html',
    expect: [
      ['#pillarGrid .pillar-card', 2, 'dua bidang layanan'],
      ['#serviceList .svc-row', 4, 'baris layanan dari admin'],
      ['#serviceList .svc-row__media', 4, 'area gambar tiap layanan'],
      ['#productGrid .prod', 1, 'produk digital'],
    ],
    actions: [
      {
        name: 'Layanan zig-zag: tiap baris punya media & teks',
        steps: async ({ val }) => {
          const r = await val(`(function(){
            var rows=[].slice.call(document.querySelectorAll('#serviceList .svc-row'));
            var ok=rows.length===4 && rows.every(function(row){
              var media=row.querySelector('.svc-row__media');
              var title=row.querySelector('.svc-row__body h3');
              var desc=row.querySelector('.svc-row__body p');
              return media && title && title.textContent.trim() && desc && desc.textContent.trim();
            });
            var imgs=[].slice.call(document.querySelectorAll('#serviceList img'));
            var broken=imgs.filter(function(i){return !(i.complete&&i.naturalWidth>0);}).length;
            return JSON.stringify({ok:ok&&broken===0,rows:rows.length,imgs:imgs.length,broken:broken});
          })()`);
          const o = JSON.parse(r || '{}');
          return { ok: !!o.ok, detail: r };
        },
      },
    ],
  },
  {
    file: 'portofolio.html',
    url: '/portofolio.html',
    expect: [
      ['#workGrid .pf', 5, 'kartu portofolio'],
      ['#filters .filter-btn', 2, 'tombol filter kategori'],
    ],
    actions: [
      {
        name: 'Filter kategori memunculkan ulang kartu',
        steps: async ({ val }) => {
          const before = await val(`document.querySelectorAll('#workGrid .pf').length`);
          const cats = await val(`[...document.querySelectorAll('#filters .filter-btn')].map(b=>b.dataset.cat)`);
          const other = cats.find((c) => c !== 'Semua');
          if (!other) return { ok: false, detail: 'tidak ada kategori kedua' };
          await val(`document.querySelector('#filters .filter-btn[data-cat="${other}"]').click()`);
          await sleep(500);
          const during = await val(`document.querySelectorAll('#workGrid .pf').length`);
          await val(`document.querySelector('#filters .filter-btn[data-cat="Semua"]').click()`);
          await sleep(500);
          const after = await val(`document.querySelectorAll('#workGrid .pf').length`);
          const ok = during > 0 && during < before && after === before;
          return { ok, detail: `${before} -> ${during} (${other}) -> ${after}` };
        },
      },
    ],
  },
  {
    file: 'tentang.html',
    url: '/tentang.html',
    expect: [
      ['#teamGrid .member', 1, 'anggota tim dari admin'],
      ['[data-bind="about"]', 1, 'teks tentang dari admin'],
    ],
    actions: [],
  },
  {
    file: 'kontak.html',
    url: '/kontak.html',
    expect: [
      ['#contactForm', 1, 'formulir kontak'],
      ['[data-wa]', 1, 'tautan WhatsApp'],
      ['#mapWrap iframe', 1, 'peta lokasi dari pengaturan'],
    ],
    actions: [
      {
        name: 'Peta lokasi mengikuti maps_query pengaturan',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var c=await (await fetch('/api/content')).json();
            var q=String((c.settings||{}).maps_query||'').trim();
            var sec=document.querySelector('#mapSection'), ifr=document.querySelector('#mapWrap iframe');
            return JSON.stringify({hidden:sec?sec.hidden:null, src:ifr?ifr.src:'', q:q});
          })()`);
          const o = JSON.parse(r || '{}');
          const ok = o.hidden === false && /google\.com\/maps\?q=/.test(o.src) && o.q && decodeURIComponent(o.src).includes(o.q);
          return { ok, detail: r };
        },
      },
      {
        name: 'Formulir kontak mengirim pesan',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var ro=window.open, rf=window.fetch;
            window.__wa=null; window.__fetch=0;
            window.open=function(u){window.__wa=u;return {closed:false};};
            window.fetch=function(){window.__fetch++;return Promise.resolve({ok:true,json:function(){return Promise.resolve({});}});};
            var f=document.querySelector('#contactForm');
            f.querySelector('[name="name"]').value='QA Test';
            f.querySelector('[name="message"]').value='Pesan uji otomatis.';
            f.querySelector('button[type="submit"]').click();
            await new Promise(function(x){setTimeout(x,220);});
            var st=document.querySelector('#status').textContent||'';
            var out={status:st,wa:window.__wa||'',fetched:window.__fetch};
            window.open=ro; window.fetch=rf;
            return JSON.stringify(out);
          })()`);
          const o = JSON.parse(r || '{}');
          const ok = /terkirim|Terima kasih/i.test(o.status || '') && /wa\.me\//.test(o.wa || '') && o.fetched >= 1;
          return { ok, detail: r };
        },
      },
    ],
  },
  {
    file: 'produk-pos.html',
    url: '/produk-pos.html',
    expect: [['h1.title-anim', 1, 'judul produk'], ['[data-wa]', 1, 'tautan WhatsApp']],
    actions: [
      {
        name: 'Konten halaman produk & fitur mengikuti data admin',
        steps: async ({ val }) => {
          const r = await val(`(async function(){
            var c=await (await fetch('/api/content')).json();
            var p=(c.products||[]).filter(function(x){return x.slug==='pos';})[0]||{};
            var feats=(c.product_features||[]).filter(function(f){return p&&Number(f.product_id)===Number(p.id);});
            var tg=document.querySelector('#prodTagline');
            var cta=document.querySelector('#ctaTitle');
            var cards=document.querySelectorAll('#featureGrid article').length;
            var firstName=(document.querySelector('#featureGrid article h3')||{}).textContent||'';
            return JSON.stringify({taglineOk:!!tg&&tg.textContent===String(p.tagline||''), ctaOk:!!cta&&cta.textContent.replace(/\\s+/g,' ').trim()===String(p.cta_title||'').replace(/\\s+/g,' ').trim(), featCount:cards, want:feats.length, firstName:firstName});
          })()`);
          const o = JSON.parse(r || '{}');
          return { ok: o.taglineOk && o.ctaOk && o.want > 0 && o.featCount === o.want, detail: r };
        },
      },
    ],
  },
  {
    file: 'produk-hris.html',
    url: '/produk-hris.html',
    expect: [['h1.title-anim', 1, 'judul produk'], ['[data-wa]', 1, 'tautan WhatsApp']],
    actions: [],
  },
  {
    file: 'produk-wenata.html',
    url: '/produk-wenata.html',
    expect: [['h1.title-anim', 1, 'judul produk'], ['[data-wa]', 1, 'tautan WhatsApp']],
    actions: [],
  },
  {
    file: 'proyek.html',
    url: '/proyek.html?id=1',
    expect: [
      ['#pTitle', 1, 'judul proyek'],
      ['#othersGrid .mini', 1, 'proyek lainnya'],
      ['[data-wa]', 1, 'tautan WhatsApp'],
    ],
    actions: [
      {
        name: 'Detail proyek memuat data dari admin',
        steps: async ({ val }) => {
          const title = await val(`document.querySelector('#pTitle').textContent`);
          const cat = await val(`!document.querySelector('#pCat').hidden`);
          return { ok: !!title && title !== 'Detail Proyek' && !!cat, detail: title };
        },
      },
    ],
  },
];

/* kata/angka yang menandakan konten rekaan atau placeholder */
const FAKE_PATTERNS = [
  { re: /Rp\s?84[,.]2/i, why: 'angka omzet fiktif' },
  { re: /1[.,]284\s*(tiket|booking)/i, why: 'jumlah tiket fiktif' },
  { re: /\+18[.,]4\s*%/i, why: 'persentase fiktif' },
  { re: /lorem\s?ipsum/i, why: 'teks placeholder' },
  { re: /SINCE\s?20\d\d/i, why: 'tahun berdiri tidak terverifikasi' },
  { re: /SEJAK\s?20\d\d/i, why: 'tahun berdiri tidak terverifikasi' },
];

/* ------------------------------------------------------------------ helper */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (u) => (await fetch(u)).json();

const results = [];
function check(page, name, ok, detail = '') {
  results.push({ page, name, ok: !!ok, detail: String(detail || '').slice(0, 160) });
}

/* ============================ 1. STATIC ANALYSIS ========================== */
function staticAudit(page) {
  const file = path.join(PUB, page.file);
  if (!fs.existsSync(file)) {
    check(page.file, 'File halaman ada', false, file);
    return null;
  }
  const html = fs.readFileSync(file, 'utf8');
  check(page.file, 'File halaman ada', true, `${(html.length / 1024).toFixed(0)} KB`);

  /* aturan §1.1 — satu file per halaman */
  const extCss = [...html.matchAll(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi)]
    .map((m) => m[0])
    .filter((tag) => {
      const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1] || '';
      return href.startsWith('/') || href.startsWith('./') || /\.css($|\?)/i.test(href);
    });
  check(
    page.file,
    'Aturan satu-file: tanpa CSS eksternal bersama',
    extCss.length === 0,
    extCss.join(' | ') || 'tidak ada'
  );
  check(page.file, 'Aturan satu-file: punya blok <style> sendiri', /<style[\s>]/i.test(html));
  check(page.file, 'Aturan satu-file: punya <script> inline sendiri', /<script>(?![\s\S]{0,40}<\/script>)/i.test(html) || /<script>\s*\n/.test(html));

  /* identitas visual (§2) */
  check(page.file, 'Identitas: aksen oranye #ff7425', /--accent:\s*#ff7425/i.test(html));
  check(page.file, 'Identitas: latar hitam', /--bg:\s*#000/i.test(html));
  check(page.file, 'Identitas: font Inter', /family=Inter/i.test(html));

  /* animasi (§3) */
  check(page.file, 'Animasi: GSAP dimuat lokal', /src="\/assets\/js\/vendor\/gsap\.min\.js"/.test(html));
  check(page.file, 'Animasi: ScrollTrigger dimuat lokal', /src="\/assets\/js\/vendor\/ScrollTrigger\.min\.js"/.test(html));
  check(page.file, 'Animasi: hormati prefers-reduced-motion', /prefers-reduced-motion/.test(html));
  check(page.file, 'Animasi: ada fallback <noscript>', /<noscript>/i.test(html));

  /* meta dasar */
  check(page.file, 'SEO: lang="id"', /<html[^>]+lang=["']id["']/i.test(html));
  check(page.file, 'SEO: ada <title>', /<title>[^<]{5,}<\/title>/i.test(html));
  check(page.file, 'SEO: ada meta description', /<meta[^>]+name=["']description["']/i.test(html));
  check(page.file, 'Responsif: ada viewport', /name=["']viewport["']/i.test(html));

  /* integritas CSS: kurung kurawal harus seimbang (bug lama: media query tidak ditutup) */
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const open = (css.match(/{/g) || []).length;
  const close = (css.match(/}/g) || []).length;
  check(page.file, 'CSS: kurung kurawal seimbang', open === close, `{ = ${open}, } = ${close}`);

  /* Konten rekaan & tautan bohong diperiksa pada MARKUP saja, bukan isi
     <script>/<style> — string di dalam JS bukan teks yang dilihat pengunjung. */
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');

  /* konten rekaan (§1.2) */
  const hits = FAKE_PATTERNS.filter((f) => f.re.test(markup)).map((f) => f.why);
  check(page.file, 'Tidak ada konten/angka rekaan', hits.length === 0, hits.join(' | '));

  /* tautan sosmed bohong: label medsos tanpa URL sungguhan */
  const fakeSocial = [...markup.matchAll(/<a\b[^>]*>\s*(Instagram|LinkedIn|Facebook|Twitter)\s*<\/a>/gi)]
    .map((m) => m[0])
    .filter((tag) => !/href=["']https?:\/\//i.test(tag));
  check(page.file, 'Tidak ada tautan medsos bohong', fakeSocial.length === 0, fakeSocial.slice(0, 2).join(' | '));

  /* nomor WhatsApp tidak boleh tertanam langsung di markup (§1.4) */
  const hardcodedWa = [...markup.matchAll(/wa\.me\/\d{6,}/gi)];
  check(page.file, 'Nomor WhatsApp tidak hardcoded di markup', hardcodedWa.length === 0, hardcodedWa.slice(0, 2).join(' | '));

  /* tautan rusak + aset hilang (§4, §1.1)
     Atribut data-* diisi runtime dari settings, jadi bukan target file. */
  const refs = [...markup.matchAll(/(?<![-\w])(?:href|src)=["']([^"']+)["']/gi)].map((m) => m[1]);
  const missing = [];
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|data:|#|\/\/)/i.test(ref)) continue;
    const clean = ref.split('?')[0].split('#')[0];
    if (!clean) continue;
    const target = path.join(PUB, clean.replace(/^\//, ''));
    if (!fs.existsSync(target)) missing.push(ref);
  }
  check(page.file, 'Semua aset & tautan internal ada', missing.length === 0, [...new Set(missing)].join(' | '));

  return html;
}

/* ============================ 2. BROWSER RUNTIME ========================== */
function launchChrome() {
  const dir = path.join(os.tmpdir(), `qa-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const proc = spawn(
    CHROME,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--window-size=1440,900', 'about:blank'],
    { stdio: 'ignore' }
  );
  return { proc, dir };
}

async function openSession() {
  for (let i = 0; i < 100; i++) {
    try {
      await getJson(`http://127.0.0.1:${PORT}/json/version`);
      break;
    } catch {
      await sleep(200);
    }
  }
  const tabs = await getJson(`http://127.0.0.1:${PORT}/json`);
  const tab = tabs.find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  const pend = new Map();
  const errs = [];
  const netFail = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      pend.get(m.id)(m);
      pend.delete(m.id);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errs.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      errs.push('EXC: ' + (d.exception?.description || d.text || '?'));
    }
    if (m.method === 'Network.loadingFailed') netFail.push(m.params.url);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
      netFail.push(`${m.params.response.status} ${m.params.response.url}`);
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));

  let id = 0;
  const send = (method, params = {}) =>
    new Promise((res) => {
      const mid = ++id;
      pend.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  const evl = (expression) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  const val = async (expression) => (await evl(expression))?.result?.result?.value;

  return {
    ws,
    send,
    val,
    evl,
    errs,
    netFail,
    reset() {
      errs.length = 0;
      netFail.length = 0;
    },
    async setViewport(width, height, mobile) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile: !!mobile });
    },
    async setReducedMotion(on) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
    },
    async setJsDisabled(off) {
      await send('Emulation.setScriptExecutionDisabled', { value: !!off });
    },
    async goto(url) {
      await send('Page.navigate', { url });
      await sleep(4200);
    },
    async shot(name) {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      if (s.result?.data) fs.writeFileSync(path.join(ROOT, '_qa', `${name}.png`), Buffer.from(s.result.data, 'base64'));
    },
  };
}

/* elemen reveal yang TIDAK BOLEH berakhir tersembunyi */
const HIDDEN_PROBE = `(function(){
  var sel='.fade-top,.fade-left,.fade-right,[data-hero],.title-anim .c';
  var bad=[];
  document.querySelectorAll(sel).forEach(function(el){
    var st=getComputedStyle(el);
    if(parseFloat(st.opacity)<0.5) bad.push(el.className||el.tagName);
  });
  return JSON.stringify({count:bad.length,sample:bad.slice(0,4)});
})()`;

/* Teks penting harus TERBACA. Elemen bisa "ada di DOM" tapi tidak terlihat:
   opacity 0, visibility hidden, atau opacity 0 milik salah satu leluhur
   (opacity diturunkan ke anak, jadi .word a=1 tetap menyembunyikan .c a=0). */
const TEXT_PROBE = `(function(){
  var sel='h1,h2,h3,.lead,.sub-title,.stat p,.stat h5,.btn,.pf .content h4';
  var bad=[];
  document.querySelectorAll(sel).forEach(function(el){
    var t=(el.textContent||'').trim();
    if(!t) return;
    var r=el.getBoundingClientRect();
    if(r.width===0&&r.height===0) return;
    var st=getComputedStyle(el);
    if(st.display==='none') return;                 /* disembunyikan sengaja (filter) */
    if(st.visibility==='hidden'){bad.push('visibility '+t.slice(0,24));return;}
    var eff=parseFloat(st.opacity),p=el.parentElement;
    while(p){eff*=parseFloat(getComputedStyle(p).opacity);p=p.parentElement;}
    if(eff<0.6) bad.push(el.tagName+'.'+String(el.className||'').split(' ')[0].slice(0,18)+' "'+t.slice(0,24)+'" a='+eff.toFixed(2));
  });
  return JSON.stringify({n:bad.length,bad:bad.slice(0,8)});
})()`;

async function browserAudit(C, page) {
  const label = page.file;

  /* --- desktop normal --- */
  C.reset();
  await C.setReducedMotion(false);
  await C.setJsDisabled(false);
  await C.setViewport(1440, 900, false);
  await C.goto(BASE + page.url);

  check(label, 'Desktop: tanpa error console', C.errs.length === 0, C.errs.slice(0, 3).join(' | '));
  check(label, 'Desktop: tanpa aset 404/gagal', C.netFail.length === 0, C.netFail.slice(0, 3).join(' | '));

  /* Preloader/intro elegan — hanya Beranda, sekali per sesi */
  if (page.file === 'index.html') {
    await C.val(`try{sessionStorage.removeItem('arthfael_intro')}catch(e){}`);
    await C.send('Page.navigate', { url: BASE + page.url });
    await sleep(350);
    const mid = await C.val(`(function(){var p=document.getElementById('preloader');return JSON.stringify({pre:!!p,disp:p?getComputedStyle(p).display:'-',logo:p?!!p.querySelector('.pl-logo'):false});})()`);
    const m = JSON.parse(mid || '{}');
    await sleep(1800);
    const hid = await C.val(`(function(){var p=document.getElementById('preloader');return JSON.stringify({disp:p?getComputedStyle(p).display:'removed',flag:(function(){try{return sessionStorage.getItem('arthfael_intro')}catch(e){return null}})()});})()`);
    const h = JSON.parse(hid || '{}');
    check(label, 'Preloader tampil saat masuk Beranda', m.pre && m.disp === 'grid' && m.logo, mid);
    check(label, 'Preloader hilang setelah selesai & menyimpan sesi', (h.disp === 'none' || h.disp === 'removed') && h.flag === '1', hid);
    await C.send('Page.navigate', { url: BASE + page.url });
    await sleep(400);
    const sec = await C.val(`(function(){var p=document.getElementById('preloader');return JSON.stringify({pre:!!p,skip:document.documentElement.classList.contains('intro-skip')});})()`);
    const s2 = JSON.parse(sec || '{}');
    check(label, 'Preloader tidak muncul lagi di kunjungan berikutnya (sesi)', !s2.pre || s2.skip, sec);
    await sleep(4000);
  }

  /* konten admin benar-benar ter-render */
  for (const [sel, min, what] of page.expect) {
    const n = await C.val(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
    check(label, `Ter-render: ${what}`, n >= min, `${sel} = ${n} (min ${min})`);
  }

  /* gambar benar-benar termuat (scroll dulu agar lazy terpicu) */
  await C.val(`window.scrollTo(0, document.body.scrollHeight)`);
  await sleep(1600);
  await C.val(`window.scrollTo(0, 0)`);
  await sleep(600);
  const brokenImgs = await C.val(`JSON.stringify([...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.currentSrc||i.src).slice(0,4))`);
  check(label, 'Tidak ada gambar rusak', JSON.parse(brokenImgs || '[]').length === 0, brokenImgs);

  /* WhatsApp memakai nomor dari admin, bukan hardcoded */
  const waHref = await C.val(`(document.querySelector('[data-wa]')?.href)||''`);
  check(label, 'Tautan WhatsApp aktif dari data admin', /wa\.me\/\d{8,}/.test(waHref), waHref.slice(0, 60));

  /* semua tautan internal benar-benar bisa dibuka */
  const deadLinks = await C.val(`(async function(){
    var seen=new Set(), bad=[];
    for(var a of document.querySelectorAll('a[href]')){
      var h=a.getAttribute('href');
      if(!h||/^(https?:|mailto:|tel:|data:|javascript:)/i.test(h)) continue;
      var path=h.split('#')[0].split('?')[0];
      if(!path) continue;
      if(seen.has(path)) continue; seen.add(path);
      try{ var r=await fetch(path,{method:'GET'}); if(r.status>=400) bad.push(r.status+' '+path); }
      catch(e){ bad.push('ERR '+path); }
    }
    return JSON.stringify(bad.slice(0,6));
  })()`);
  const dead = JSON.parse(deadLinks || '[]');
  check(label, 'Tidak ada tautan internal mati', dead.length === 0, dead.join(' | '));

  /* tombol menu wajib ada & berfungsi (buka + tutup offcanvas) */
  const menuOk = await C.val(`(async function(){
    var b=document.querySelector('#menuBtn'), oc=document.querySelector('#offcanvas');
    if(!b||!oc) return JSON.stringify({ok:false,why:'tidak ada menuBtn/offcanvas'});
    var r=b.getBoundingClientRect(); if(r.width===0||getComputedStyle(b).display==='none') return JSON.stringify({ok:false,why:'tombol tak tampil'});
    b.click(); await new Promise(function(x){setTimeout(x,450);});
    var open=oc.classList.contains('open');
    var cl=document.querySelector('#offcanvasClose'); if(cl)cl.click();
    await new Promise(function(x){setTimeout(x,300);});
    var closed=!oc.classList.contains('open'); document.body.style.overflow='';
    return JSON.stringify({ok:open&&closed,open:open,closed:closed});
  })()`);
  const mo = JSON.parse(menuOk || '{}');
  check(label, 'Tombol menu membuka & menutup menu', !!mo.ok, menuOk);

  /* interaksi fungsional */
  for (const act of page.actions) {
    const out = await act.steps({ val: C.val });
    check(label, `Interaksi: ${act.name}`, out.ok, out.detail);
  }

  /* judul hero wajib terlihat di layar pertama */
  const heroTxt = await C.val(`(function(){var t=document.querySelector('.banner-title h1,.banner-title,h1');
    if(!t)return 'no h1';var r=t.getBoundingClientRect();var st=getComputedStyle(t);
    var chars=t.querySelectorAll('.c'),hidden=0;
    chars.forEach(function(c){if(parseFloat(getComputedStyle(c).opacity)<0.6)hidden++;});
    return JSON.stringify({text:(t.textContent||'').trim().slice(0,40),opacity:st.opacity,inView:r.top<innerHeight&&r.bottom>0,chars:chars.length,hiddenChars:hidden});})()`);
  const ht = JSON.parse(heroTxt || '{}');
  check(label, 'Judul hero terlihat di layar pertama', !!ht.inView && !ht.hiddenChars && (ht.chars || 0) > 0, heroTxt);

  /* PEMECAHAN TEKS TIDAK BOLEH MENGHILANGKAN SPASI.
     Bug lama: splitChars membuang whitespace sehingga "WE ARE CREATIVE"
     terbaca "WEARECREATIVE". Bandingkan teks sebelum vs sesudah dipecah. */
  const wordProbe = await C.val(`(function(){
    var bad=[];
    document.querySelectorAll('[data-split]').forEach(function(el){
      var want=el.getAttribute('data-split-text')||'';
      var got=(el.textContent||'').replace(/\\s+/g,' ').trim();
      var w=want.split(' ').filter(Boolean), g=got.split(' ').filter(Boolean);
      /* words must survive, and the count of words must not collapse */
      if(w.length>1 && g.length<w.length)
        bad.push('"'+want.slice(0,30)+'" -> "'+got.slice(0,30)+'"');
      else if(w.join('')!==g.join(''))
        bad.push('huruf berubah: "'+want.slice(0,26)+'" vs "'+got.slice(0,26)+'"');
    });
    return JSON.stringify({n:bad.length,bad:bad.slice(0,4)});
  })()`);
  const wp = JSON.parse(wordProbe);
  check(label, 'Animasi judul tidak menghilangkan spasi/kata', wp.n === 0, wp.bad.join(' | '));

  /* Gulir seluruh halaman agar semua reveal (once:true) sempat terpicu,
     baru periksa apakah masih ada teks yang tersisa dalam keadaan tersembunyi. */
  await C.val(`(async function(){
    var h=document.body.scrollHeight, step=window.innerHeight*0.8;
    for(var y=0;y<=h;y+=step){window.scrollTo(0,y);await new Promise(function(r){setTimeout(r,220);});}
    window.scrollTo(0,0);
  })()`);
  await sleep(2600);

  const revealed = await C.val(`(function(){var a=[...document.querySelectorAll('.fade-top,.fade-left,.fade-right')];
    return JSON.stringify({total:a.length,shown:a.filter(e=>parseFloat(getComputedStyle(e).opacity)>0.9).length});})()`);
  const rv = JSON.parse(revealed || '{"total":0,"shown":0}');
  check(label, 'Animasi reveal membuat elemen tampil', rv.shown >= Math.min(5, rv.total), revealed);

  const tp = JSON.parse(await C.val(TEXT_PROBE));
  check(label, 'Semua judul & teks penting terlihat', tp.n === 0, tp.bad.join(' | '));

  /* overflow desktop */
  const ovD = await C.val(`JSON.stringify({sw:document.documentElement.scrollWidth,iw:document.documentElement.clientWidth})`);
  const ovd = JSON.parse(ovD);
  check(label, 'Desktop 1440: tanpa overflow horizontal', ovd.sw <= ovd.iw + 1, ovD);

  await C.setViewport(1440, 900, false);
  await C.val(`window.scrollTo(0,0)`);
  await sleep(500);
  await C.shot(label.replace('.html', '') + '-desktop');

  /* --- mobile --- */
  for (const [w, h, tag] of [[390, 844, 'Mobile 390'], [768, 1024, 'Tablet 768']]) {
    C.reset();
    await C.setViewport(w, h, w < 500);
    await C.goto(BASE + page.url);
    const ov = await C.val(`JSON.stringify({sw:document.documentElement.scrollWidth,iw:document.documentElement.clientWidth})`);
    const o = JSON.parse(ov);
    check(label, `${tag}: tanpa overflow horizontal`, o.sw <= o.iw + 1, ov);
    if (o.sw > o.iw + 1) {
      const worst = await C.val(`(function(){var iw=document.documentElement.clientWidth,b=[];
        document.querySelectorAll('body *').forEach(function(el){var r=el.getBoundingClientRect();
        if(r.right>iw+1){var s=getComputedStyle(el);if(s.overflowX==='hidden'||s.overflowX==='clip')return;
        b.push((el.tagName+'.'+String(el.className||'').split(' ')[0])+' +'+Math.round(r.right-iw));}});
        return b.sort().slice(0,6).join(', ');})()`);
      check(label, `${tag}: penyebab overflow`, false, worst);
    }
    check(label, `${tag}: tanpa error console`, C.errs.length === 0, C.errs.slice(0, 2).join(' | '));
    if (w === 390) await C.shot(label.replace('.html', '') + '-mobile');
  }

  /* --- reduced motion: konten harus langsung tampil --- */
  C.reset();
  await C.setViewport(1440, 900, false);
  await C.setReducedMotion(true);
  await C.goto(BASE + page.url);
  const rmProbe = await C.val(HIDDEN_PROBE);
  const rm = JSON.parse(rmProbe);
  check(label, 'Reduced motion: semua konten langsung tampil', rm.count === 0, rmProbe);
  const rmTxt = JSON.parse(await C.val(TEXT_PROBE));
  check(label, 'Reduced motion: judul & teks terbaca', rmTxt.n === 0, rmTxt.bad.join(' | '));
  check(label, 'Reduced motion: tanpa error console', C.errs.length === 0, C.errs.slice(0, 2).join(' | '));
  await C.setReducedMotion(false);

  /* --- JS dimatikan: konten tetap terbaca --- */
  C.reset();
  await C.setJsDisabled(true);
  await C.goto(BASE + page.url);
  const noJsProbe = await C.val(HIDDEN_PROBE);
  const nj = JSON.parse(noJsProbe);
  check(label, 'JS dimatikan: konten tetap terlihat', nj.count === 0, noJsProbe);
  const njTxt = JSON.parse(await C.val(TEXT_PROBE));
  check(label, 'JS dimatikan: judul & teks terbaca', njTxt.n === 0, njTxt.bad.join(' | '));
  await C.setJsDisabled(false);
}

/* ============================ 3. HEADER CONSISTENCY ====================== */
/* Semua halaman publik wajib punya header & tombol menu yang sama persis
   (regresi: dulu Beranda/Portofolio beda dari halaman lain). */
function normHeaderHtml(html) {
  let h = (html.match(/<header class="header"[\s\S]*?<\/header>/) || [''])[0];
  return h
    .replace(/\s*\/>/g, '>') /* abaikan gaya self-closing XHTML (cosmetic) */
    .replace(/\s*class="active"/g, '')
    .replace(/\s*aria-current="page"/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
}
function offLinks(html) {
  const m = html.match(/<div class="offcanvas"[\s\S]*?<nav class="offcanvas__links"[^>]*>([\s\S]*?)<\/nav>/);
  if (!m) return null;
  return (m[1].match(/href="([^"]+)"/g) || []).map((s) => s.replace(/href="|"/g, '')).join(',');
}
function headerConsistencyAudit() {
  const files = fs.readdirSync(PUB).filter((f) => f.endsWith('.html') && f !== 'admin.html');
  if (!files.length) return;
  const ref = fs.readFileSync(path.join(PUB, files[0]), 'utf8');
  const refHeader = normHeaderHtml(ref);
  const refOff = offLinks(ref);
  check('header', 'Header kanonik terdeteksi (navbar__logo + nav-desktop + menu-btn)', /navbar__logo/.test(refHeader) && /nav-desktop/.test(refHeader) && /menu-btn/.test(refHeader), files[0]);
  for (const f of files) {
    const html = fs.readFileSync(path.join(PUB, f), 'utf8');
    const h = normHeaderHtml(html);
    check(f, 'Header identik dengan halaman lain', h === refHeader, h === refHeader ? 'sama' : 'BEDA dari ' + files[0]);
    check(f, 'Header punya tombol menu (menu-btn)', /id="menuBtn"/.test(h) && /class="menu-btn"/.test(h));
    const navM = h.match(/<nav class="nav-desktop"[^>]*>([\s\S]*?)<\/nav>/);
    const navCount = navM ? (navM[1].match(/<a href=/g) || []).length : 0;
    check(f, 'Header punya 5 tautan (Beranda…Kontak)', navCount === 5, navCount + ' tautan');
    check(f, 'Offcanvas 5 tautan sama dengan halaman lain', offLinks(html) === refOff, offLinks(html) === refOff ? 'sama' : 'BEDA');
  }
}

/* ============================ 4. API INTEGRITY ============================ */
async function apiAudit() {
  let content;
  try {
    content = await getJson(`${BASE}/api/content`);
  } catch (e) {
    check('api', 'Server /api/content dapat dijangkau', false, e.message);
    return;
  }
  check('api', 'Server /api/content dapat dijangkau', true);
  check('api', 'Testimoni draf tidak bocor ke publik', Array.isArray(content.testimonials), `jumlah tayang = ${(content.testimonials || []).length}`);
  const leak = (content.testimonials || []).filter((t) => Number(t.is_draft) === 1);
  check('api', 'Endpoint publik menyaring is_draft', leak.length === 0, `${leak.length} draf bocor`);
  const pub = content.testimonials || [];
  check('api', 'Testimoni publik maksimal 8', pub.length <= 8, `${pub.length} item`);
  const googleBad = pub.filter((t) => (t.source || 'admin') === 'google' && (Number(t.rating) < 3 || Number(t.rating) > 5));
  check('api', 'Ulasan Google publik hanya rating 3–5', googleBad.length === 0, `${googleBad.length} di luar rentang`);
  const adminBeforeGoogle = (() => {
    let seenGoogle = false;
    for (const t of pub) { const g = (t.source || 'admin') === 'google'; if (g) seenGoogle = true; else if (seenGoogle) return false; }
    return true;
  })();
  check('api', 'Testimoni admin tampil lebih dulu daripada Google', adminBeforeGoogle);
  const googleRatings = pub.filter((t) => (t.source || 'admin') === 'google').map((t) => Number(t.rating));
  const googleSorted = JSON.stringify(googleRatings) === JSON.stringify([...googleRatings].sort((a, b) => b - a));
  check('api', 'Ulasan Google diurutkan rating tertinggi dulu (5★ depan)', googleSorted, googleRatings.join(',') || '(tak ada)');
  check('api', 'Nomor WhatsApp tersedia di pengaturan', !!String(content.settings?.whatsapp || '').replace(/\D/g, ''), content.settings?.whatsapp || '(kosong)');
  // Form kontak mengarahkan langsung ke WhatsApp admin (simpan + buka WA)
  for (const f of ['index.html', 'kontak.html']) {
    const html = fs.readFileSync(path.join(PUB, f), 'utf8');
    check('api', `Form ${f} membentuk tautan wa.me`, /wa\.me\/['"]?\+?\s*\w/.test(html) || /'https:\/\/wa\.me\/'\+/.test(html) || /wa\.me\//.test(html) && /encodeURIComponent/.test(html));
    check('api', `Form ${f} membuka WhatsApp (window.open/_blank)`, /window\.open\([^)]*_blank/.test(html));
    check('api', `Tombol form ${f} berlabel WhatsApp`, /Kirim via WhatsApp/i.test(html));
  }
}

/* ============================ 5. ADMIN PANEL ============================== */
/* Panel admin memang multi-file (admin.css/admin.js terpisah) — dikecualikan
   dari aturan satu-file, tapi tetap wajib konsisten brand & berfungsi. */
async function adminAudit() {
  const adminHtmlPath = path.join(PUB, 'admin.html');
  if (!fs.existsSync(adminHtmlPath)) {
    check('admin', 'File admin.html ada', false, adminHtmlPath);
    return;
  }
  const html = fs.readFileSync(adminHtmlPath, 'utf8');
  check('admin', 'File admin.html ada', true);
  check('admin', 'Admin memuat admin.css', /\/assets\/css\/admin\.css/.test(html));
  check('admin', 'Admin memuat admin.js', /\/assets\/js\/admin\.js/.test(html));
  check('admin', 'Admin tidak memakai style.css publik', !/style\.css/.test(html));
  check('admin', 'Admin punya form login (#loginForm)', /id="loginForm"/.test(html));
  check('admin', 'Admin punya sidebar nav (#sidebarNav)', /id="sidebarNav"/.test(html));

  const cssPath = path.join(PUB, 'assets/css/admin.css');
  const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
  check('admin', 'Tema admin pakai aksen brand #ff7425', /#ff7425/i.test(css));
  check('admin', 'Tema admin pakai font Inter', /Inter/i.test(css));

  const jsPath = path.join(PUB, 'assets/js/admin.js');
  const js = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
  check('admin', 'Pengaturan admin punya field Instagram', /['"]instagram['"]/.test(js));
  check('admin', 'Pengaturan admin punya field video_id', /['"]video_id['"]/.test(js));
  check('admin', 'Portofolio punya tautan "Lihat di situs"', /proyek\.html\?id=/.test(js));
  check('admin', 'Admin punya menu Produk', /data-tab="products"/.test(html) && /renderProducts/.test(js));
  check('admin', 'Pengaturan admin punya field slogan footer', /['"]footer_tagline['"]/.test(js));
  check('admin', 'Pengaturan admin punya field gambar utama', /['"]hero_image['"]/.test(js));
  check('admin', 'Pengaturan punya kontrol bentuk/ukuran/penyesuaian gambar hero', /['"]hero_image_shape['"]/.test(js) && /['"]hero_image_size['"]/.test(js) && /['"]hero_image_fit['"]/.test(js));
  check('admin', 'Pengaturan punya kontrol ukuran kartu video', /['"]video_size['"]/.test(js));
  check('admin', 'Pengaturan punya gambar Tentang #2', /['"]about_image_2['"]/.test(js));
  check('admin', 'Admin menampilkan teks ukuran desain gambar', /desain 1200/.test(js) && /desain 1280/.test(js) && /desain 900/.test(js));
  check('admin', 'Testimoni punya field sumber/Google', /['"]source['"]/.test(js) && /['"]review_date['"]/.test(js) && /['"]source_url['"]/.test(js));
  /* Pengaturan Situs = 1 halaman bertab (bukan halaman panjang ke bawah) */
  check('admin', 'Pengaturan memakai tab, bukan satu halaman panjang', /id="settingsTabs"/.test(js) && /class="tabs"/.test(js));
  check('admin', 'Pengaturan: panel tab + satu form simpan semua', /tab-panel/.test(js) && /id="settingsForm"/.test(js));
  check('admin', 'Pengaturan: tab Keamanan dengan tombol Ganti Password', /id="passwordBtn"/.test(js));
  check('admin', 'Pengaturan: gaya tab ada di admin.css', /\.tab--active/.test(css) && /\.tab-panel--active/.test(css));
  /* pastikan field kunci tiap halaman tetap ter-render (tidak hilang saat dipecah jadi tab) */
  const keyFields = ['home_hero_line1', 'layanan_cta_lead', 'portofolio_hero_title', 'tentang_cta_title', 'kontak_map_title', 'proyek_others_title'];
  const missingKeys = keyFields.filter((k) => !new RegExp("['\"]" + k + "['\"]").test(js));
  check('admin', 'Pengaturan: semua field teks halaman tetap ada', missingKeys.length === 0, missingKeys.join(', ') || 'lengkap');

  /* runtime: login + tiap tabel CRUD merespons */
  const pw = process.env.ADMIN_PASSWORD || 'arthfael2026';
  let cookie = '';
  try {
    const res = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: pw }),
    });
    if (res.status === 200) {
      const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
      cookie = sc.map((c) => c.split(';')[0]).join('; ');
    }
    check('admin', 'Login admin berhasil (200)', res.status === 200, res.status === 200 ? '' : `status ${res.status} — set ADMIN_PASSWORD bila kata sandi diubah`);
  } catch (e) {
    check('admin', 'Login admin berhasil (200)', false, e.message);
  }

  if (cookie) {
    for (const t of ['services', 'projects', 'team', 'testimonials', 'clients', 'messages', 'products', 'product_features', 'solutions', 'solution_images']) {
      try {
        const r = await fetch(`${BASE}/api/admin/${t}`, { headers: { Cookie: cookie } });
        const j = await r.json();
        const list = Array.isArray(j.items) ? j.items : Array.isArray(j.messages) ? j.messages : null;
        check('admin', `Tabel ${t} merespons`, r.status === 200 && Array.isArray(list), r.status === 200 ? `${(list || []).length} item` : `status ${r.status}`);
      } catch (e) {
        check('admin', `Tabel ${t} merespons`, false, e.message);
      }
    }
    try {
      const j = await getJson(`${BASE}/api/content`);
      const s = j.settings || {};
      check('admin', 'Pengaturan publik memuat video_id', 'video_id' in s, String(s.video_id));
      check('admin', 'Pengaturan publik memuat instagram', 'instagram' in s, JSON.stringify(s.instagram));
      check('admin', 'Pengaturan publik memuat footer_tagline', 'footer_tagline' in s, JSON.stringify(s.footer_tagline));
      check('admin', 'Pengaturan publik memuat hero_image', 'hero_image' in s, JSON.stringify(s.hero_image));
      const products = Array.isArray(j.products) ? j.products : [];
      const posFeats = (Array.isArray(j.product_features) ? j.product_features : []).filter((f) => products.some((p) => p.slug === 'pos' && Number(p.id) === Number(f.product_id)));
      check('admin', 'Data produk & fitur tersedia untuk publik', products.length >= 3 && posFeats.length >= 1, `${products.length} produk, ${posFeats.length} fitur POS`);
      const solutions = Array.isArray(j.solutions) ? j.solutions : [];
      check('admin', 'Solusi unggulan tersedia & maksimal 6 untuk publik', solutions.length >= 1 && solutions.length <= 6, `${solutions.length} solusi`);
      const services = Array.isArray(j.services) ? j.services : [];
      check('admin', 'Layanan memuat kolom gambar (image & icon_image)', services.length >= 1 && services.every((x) => 'image' in x && 'icon_image' in x), `${services.length} layanan`);
    } catch (e) {
      check('admin', 'Pengaturan publik memuat video_id', false, e.message);
    }
  }
}

/* ================================ MAIN ==================================== */
function cleanupTestMessages() {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const dbPath = path.join(ROOT, 'data', 'arthfael.db');
    if (!fs.existsSync(dbPath)) return;
    const db = new DatabaseSync(dbPath);
    const info = db.prepare("DELETE FROM messages WHERE name = 'QA Test'").run();
    if (info.changes) console.log(`(membersihkan ${info.changes} pesan uji formulir)\n`);
  } catch (e) {
    console.log(`(catatan: gagal membersihkan pesan uji: ${e.message})\n`);
  }
}

/* Fixture galeri: tambah sementara 2 gambar ke solusi pertama agar carousel bisa
   diuji di Beranda, lalu dihapus lagi setelah QA selesai (tidak mengotori data). */
async function setupGalleryFixture() {
  try {
    const login = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD || 'arthfael2026' }),
    });
    if (!login.ok) return;
    const sc = login.headers.getSetCookie ? login.headers.getSetCookie() : [login.headers.get('set-cookie')].filter(Boolean);
    const cookie = sc.map((c) => c.split(';')[0]).join('; ');
    const content = await getJson(`${BASE}/api/content`);
    const sol = (content.solutions || [])[0];
    if (!sol) return;
    const img = (content.settings && content.settings.hero_image) || '/assets/img/hero.webp';
    const post = (b) =>
      fetch(`${BASE}/api/admin/solution_images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(b),
      });
    await post({ solution_id: sol.id, image: img, caption: 'QA Tampilan 1', sort_order: 9001 });
    await post({ solution_id: sol.id, image: img, caption: 'QA Tampilan 2', sort_order: 9002 });
  } catch (e) {
    console.log(`(catatan: gagal menyiapkan fixture galeri: ${e.message})\n`);
  }
}
function cleanupGalleryFixture() {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const dbPath = path.join(ROOT, 'data', 'arthfael.db');
    if (!fs.existsSync(dbPath)) return;
    const db = new DatabaseSync(dbPath);
    const info = db.prepare("DELETE FROM solution_images WHERE caption LIKE 'QA Tampilan%'").run();
    if (info.changes) console.log(`(membersihkan ${info.changes} gambar galeri uji)\n`);
  } catch (e) {
    console.log(`(catatan: gagal membersihkan galeri uji: ${e.message})\n`);
  }
}
(async () => {
  const only = process.argv[2];
  const pages = only ? PAGES.filter((p) => p.file.includes(only)) : PAGES;
  if (!pages.length) {
    console.error(`Halaman "${only}" tidak terdaftar di tools/qa.js`);
    process.exit(2);
  }
  fs.mkdirSync(path.join(ROOT, '_qa'), { recursive: true });

  console.log(`\nQ A  G E R B A N G  K U A L I T A S  —  ${pages.map((p) => p.file).join(', ')}\n`);

  await setupGalleryFixture();
  await apiAudit();
  headerConsistencyAudit();
  await adminAudit();
  for (const p of pages) staticAudit(p);

  let chrome;
  try {
    chrome = launchChrome();
    const C = await openSession();
    await C.send('Page.enable');
    await C.send('Runtime.enable');
    await C.send('Log.enable');
    await C.send('Network.enable');
    for (const p of pages) {
      if (!fs.existsSync(path.join(PUB, p.file))) continue;
      await browserAudit(C, p);
    }
    C.ws.close();
  } catch (e) {
    check('runner', 'Chrome headless dapat dijalankan', false, e.message);
  } finally {
    if (chrome) {
      chrome.proc.kill();
      try {
        fs.rmSync(chrome.dir, { recursive: true, force: true });
      } catch {}
    }
  }

  cleanupTestMessages();
  cleanupGalleryFixture();

  let pass = 0;
  const fails = [];
  let last = '';
  console.log('');
  for (const r of results) {
    if (r.page !== last) {
      console.log(`── ${r.page} ${'─'.repeat(Math.max(0, 40 - r.page.length))}`);
      last = r.page;
    }
    console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}${r.detail ? `   [${r.detail}]` : ''}`);
    r.ok ? pass++ : fails.push(r);
  }
  console.log(`\n${pass}/${results.length} LULUS, ${fails.length} GAGAL\n`);
  if (fails.length) {
    console.log('Yang harus diperbaiki:');
    fails.forEach((f) => console.log(`  • [${f.page}] ${f.name} — ${f.detail}`));
    console.log('');
  }
  process.exit(fails.length ? 1 : 0);
})();
