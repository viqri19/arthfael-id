# syntax=docker/dockerfile:1
FROM node:24-slim

ENV NODE_ENV=production
WORKDIR /app

# Salin manifest (struktur standar). Tidak menjalankan `npm install`:
# server hanya memakai modul bawaan Node (node:http, node:sqlite, dll)
# dan GSAP sudah tersedia di public/assets/js/vendor/.
COPY package.json package-lock.json ./

# Salin kode aplikasi
COPY src ./src
COPY public ./public

EXPOSE 3000

# Healthcheck: pastikan API publik merespons
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/content').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
