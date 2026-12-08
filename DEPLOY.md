# DEPLOY — ARTHFAEL.ID (Docker)

Panduan singkat men-deploy aplikasi ke server/VPS memakai image dari **GitHub Container Registry (GHCR)**.

Image: `ghcr.io/viqri19/arthfael-id:latest` (Public)

---

## 1. Prasyarat server
- Docker + Docker Compose terpasang.
- Port **8080** (atau pilihan Anda) terbuka / tidak dipakai.
- (Disarankan) domain + akses untuk memasang HTTPS (lihat bagian 4).

## 2. Ambil file compose
Salin `docker-compose.prod.yml` dan `.env.example` ke server (mis. via scp/git), lalu:

```bash
cp .env.example .env
# edit .env -> set ADMIN_PASSWORD yang kuat (dipakai saat database pertama kali dibuat)
```

> **Penting:** `ADMIN_PASSWORD` hanya dipakai saat database masih kosong. Kalau dikosongkan,
> server membuat password acak dan mencetaknya sekali di log:
> `docker logs arthfael-web | grep -i password`

## 3. Seed gambar upload (sekali saja)
Image sudah membawa gambar default di `/app/public/uploads`, tetapi **volume** `arthfael_uploads`
menutupinya sehingga kosong saat pertama kali. Jalankan sekali untuk menyalin isi image ke volume:

```bash
docker run --rm -v arthfael_uploads:/dst ghcr.io/viqri19/arthfael-id:latest \
  sh -c "cp -rn /app/public/uploads/. /dst/ && echo 'uploads seeded'"
```

## 4. Jalankan
```bash
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps      # harus "healthy"
```
Situs: **http://IP-SERVER:8080**

---

## 5. HTTPS (WAJIB untuk produksi)
Docker hanya menyajikan HTTP. Login admin mengirim password → **harus** di balik HTTPS.
Cara termudah: **Caddy** (auto-HTTPS via Let's Encrypt).

`/etc/caddy/Caddyfile`:
```
domain-anda.com {
    reverse_proxy 127.0.0.1:8080
}
```
```bash
sudo systemctl reload caddy
```
Alternatif: Nginx + Certbot. Pastikan port 80/443 terbuka dan DNS domain mengarah ke server.

---

## 6. Update versi (redeploy)
Setiap push ke `main`, GitHub Actions otomatis build & push image baru. Di server:
```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## 7. Backup & restore
**Backup** (data DB + gambar) ke file di folder saat ini:
```bash
docker run --rm -v arthfael_data:/d -v "$PWD:/b" alpine \
  tar czf /b/backup-data-$(date +%F).tgz -C /d .
docker run --rm -v arthfael_uploads:/u -v "$PWD:/b" alpine \
  tar czf /b/backup-uploads-$(date +%F).tgz -C /u .
```
**Restore** (contoh data):
```bash
docker run --rm -v arthfael_data:/d -v "$PWD:/b" alpine \
  sh -c "rm -rf /d/* && tar xzf /b/backup-data-YYYY-MM-DD.tgz -C /d"
```
Jadwalkan backup rutin (cron) dan simpan di luar server.

## 8. Checklist keamanan
- [ ] **HTTPS aktif** (Caddy/Nginx) — jangan biarkan login lewat HTTP polos.
- [ ] **ADMIN_PASSWORD** kuat, dan ganti via panel admin bila perlu.
- [ ] Jangan ekspos port mentah ke internet; cukup 80/443 (proxy) — 8080 boleh hanya localhost.
- [ ] **Backup rutin** `arthfael_data` & `arthfael_uploads`.
- [ ] Firewall: hanya buka port yang perlu (22, 80, 443).
- [ ] Repo/package bisa dibuat **Private** kapan saja (Settings → Change visibility).

## 9. Catatan SQLite
- Cocok untuk traffic kecil (company profile). Data ada di volume `arthfael_data` (file `arthfael.db`).
- Jangan jalankan lebih dari 1 container yang menulis ke volume yang sama.
- Untuk skala besar/paralel berat, pertimbangkan migrasi ke PostgreSQL.
