# RandevuTakip — Coolify Production Deployment Guide

Bu rehber, **RandevuTakip Multi-Tenant SaaS** uygulamasını **Coolify** üzerinde sıfırdan, güvenli ve tekrar üretilebilir şekilde yayınlamak için hazırlanmıştır.

---

## 1. Mimari Özeti

- **Uygulama:** Next.js 16 (Standalone output, Node 20 Alpine, port `3000`)
- **Veritabanı:** PostgreSQL 16 Alpine (`pgdata` kalıcı volume)
- **Başlangıç Akışı (`docker-entrypoint.sh`):**
  1. `prisma/migrations/0001_init` üzerinden deterministik `prisma migrate deploy` çalıştırılır (`prisma/migrations` boşsa güvenli fallback `db push --skip-generate`).
  2. İdempotent `node prisma/seed.mjs` çalıştırılır (3 abonelik planı + `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` tanımlıysa Süper Admin hesabı).
  3. `exec node server.js` ile Next.js standalone sunucusu başlatılır.
- **Healthcheck:** `GET /api/health` (HTTP `200` + PostgreSQL gecikme kontrolü)
- **Otomatik Tamamlama:** `src/instrumentation.ts` üzerinden her 60 saniyede bir PostgreSQL advisory lock (`884210`) korumalı çalışır. İstenirse `/admin/health` ekranından manuel tetiklenebilir.

---

## 2. Coolify Kurulum Seçenekleri

### Seçenek A (Önerilen): Docker Compose ile Tek Servis
1. Coolify'da **Project → Environment → + New Resource → Git Repository** seçin.
2. Build Pack olarak **Docker Compose** seçin (`docker-compose.yml` otomatik algılanır).
3. **Environment Variables** sekmesinde aşağıdaki değişkenleri tanımlayın.
4. `app` servisi için **Domains** alanına alan adınızı girin (ör. `https://app.sirketiniz.com`) ve port olarak `3000` belirtin (Coolify Traefik otomatik SSL/TLS üretir).
5. **Deploy** butonuna basın.

### Seçenek B: Ayrı PostgreSQL Servisi + Dockerfile
1. Coolify'da önce **+ New Resource → Databases → PostgreSQL 16** oluşturun ve internal connection URL'yi kopyalayın.
2. Ardından Git deposunu **Dockerfile** build pack ile ekleyin.
3. Exposed Port: `3000`.
4. Healthcheck Path: `/api/health`, Port: `3000`.
5. Internal PostgreSQL adresini `DATABASE_URL` olarak tanımlayıp deploy edin.

---

## 3. Zorunlu Ortam Değişkenleri

| Değişken | Zorunlu | Açıklama |
| --- | --- | --- |
| `POSTGRES_DB` | Compose | Veritabanı adı (varsayılan: `randevutakip`) |
| `POSTGRES_USER` | Compose | Veritabanı kullanıcısı (varsayılan: `randevutakip`) |
| `POSTGRES_PASSWORD` | Evet | Güçlü PostgreSQL şifresi |
| `DATABASE_URL` | Evet | PostgreSQL bağlantısı (Compose içinde otomatik üretilir) |
| `COOKIE_SECURE` | Hayır | Production HTTPS için `true` (varsayılan). Yerel düz HTTP Docker testlerinde `false` |
| `SESSION_SECRET` | Opsiyonel | DB tabanlı opak SHA-256 oturum tokenları kullanılır; ileride imzalama için ayrılmıştır |
| `CRON_SECRET` | Önerilen | `/api/cron/auto-complete` endpoint'i için Bearer token |
| `SUPER_ADMIN_EMAIL` | İlk Kurulum | İlk Süper Admin giriş e-postası |
| `SUPER_ADMIN_PASSWORD` | İlk Kurulum | İlk Süper Admin güçlü şifresi (girişten sonra değiştirmeniz önerilir) |
| `APP_URL` | Evet | Tam HTTPS adresi (ör. `https://app.sirketiniz.com`) |
| `TZ` | Önerilen | `Europe/Istanbul` |

> **Güvenlik Notu:** Üretimde `NODE_ENV=production` iken `SUPER_ADMIN_EMAIL` ve `SUPER_ADMIN_PASSWORD` tanımlı değilse `seed.mjs` varsayılan geliştirme şifresiyle hesap **oluşturmaz**.

---

## 4. İlk Yayın Sonrası Kontroller

1. **Sağlık Endpoint'i:**
   ```bash
   curl -fsS https://app.sirketiniz.com/api/health
   ```
   `{"ok":true,"db":"ok",...}` dönmelidir.
2. **Süper Admin Girişi:** `/login` üzerinden `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` ile giriş yapın; otomatik olarak `/admin` paneline yönlendirilirsiniz.
3. **Sistem Sağlığı:** `/admin/health` sayfasından PostgreSQL gecikmesini ve tablo sayılarını doğrulayın.
4. **İlk İşletme Oluşturma:** `/admin/tenants` → **Yeni İşletme Oluştur** sihirbazı ile ilk gerçek işletmenizi ve yönetici hesabını oluşturun.

---

## 5. Opsiyonel: Demo İşletme Verisi Yükleme

Demo verisi (`aura-guzellik`) üretimde **otomatik yüklenmez**. Yalnızca test/demo ortamında isterseniz Coolify **Terminal** sekmesinden çalıştırabilirsiniz:

```bash
node prisma/seed-demo.mjs
```

> Demo kullanıcılar: `selin@auraguzellik.local`, `deniz@auraguzellik.local`, `elif@auraguzellik.local` (`Demo123!`). Canlı ortamda kullanmayın.

---

## 6. Veritabanı Yedekleme & Bakım

- Coolify PostgreSQL kaynağınızda **Scheduled Backups** özelliğini günlük olarak aktif edin (S3 / Backblaze B2 uyumlu).
- Manuel yedek alma:
  ```bash
  docker exec -t <postgres-container-name> pg_dump -U randevutakip randevutakip | gzip > backup-$(date +%Y%m%d).sql.gz
  ```
- Yedekten geri yükleme:
  ```bash
  gunzip -c backup-YYYYMMDD.sql.gz | docker exec -i <postgres-container-name> psql -U randevutakip -d randevutakip
  ```

---

## 7. Faz 2: NetGSM / Santral Sesli Arama Modülü Notları

- Sesli arama onayı altyapısı şemada hazırdır (`TenantCallIntegration`, `AppointmentCallQueue`).
- Her işletme için Süper Admin `/admin/tenants/[id]` üzerinden `Arama Modülü` iznini açıp kapatabilir.
- İzin kapatıldığında işletmenin `TenantCallIntegration.isEnabled` alanı otomatik olarak `false` yapılır.
- Faz 2'de NetGSM / Custom SIP sağlayıcısı devreye alındığında API anahtarları ve webhook gizli anahtarları işletme bazlı olarak `TenantCallIntegration` tablosunda yönetilir.
