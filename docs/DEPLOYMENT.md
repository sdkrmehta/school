# Production Deployment & Hosting Guide
## S.B. PUBLIC SCHOOL

The platform supports dual deployment targets:
1. **Cloudflare Workers + D1** (`wrangler.toml`, default `npm run build`).
2. **Docker Compose + Node.js 24 LTS + PostgreSQL 16 + Redis 7** (`BUILD_TARGET=node`, `Dockerfile`, `docker-compose.yml`).

---

## Option 1: Cloudflare Workers + D1

1. **Provision or Upgrade D1 Schema:**
   - Fresh database initialization:
     ```bash
     npm run build:d1-sql
     npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_init.sql
     ```
   - Upgrading an existing D1 database safely while preserving records:
     ```bash
     npx wrangler d1 execute sb-public-school-db --remote --file=prisma/migrations_d1/0004_security_hardening.sql
     ```
2. **Seed Initial Super Admin (Never Commit `prisma/d1_seed.sql`):**
   ```bash
   INITIAL_ADMIN_EMAIL="admin@sbpublicschool.in" INITIAL_ADMIN_PASSWORD="StrongPassword#2026!" NODE_ENV=production node scripts/seed_d1.mjs
   npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_seed.sql
   rm prisma/d1_seed.sql
   ```
3. **Set Encrypted Cloudflare Secrets:**
   ```bash
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put PII_ENCRYPTION_KEY
   npx wrangler secret put CLOUDFLARE_TURNSTILE_SECRET_KEY
   npx wrangler secret put PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY
   npx wrangler secret put RESEND_API_KEY
   # Optional for Workers Redis REST rate limiting (otherwise D1 RateLimitBucket is used automatically):
   npx wrangler secret put UPSTASH_REDIS_REST_URL
   npx wrangler secret put UPSTASH_REDIS_REST_TOKEN
   ```
4. **Build & Deploy:**
   ```bash
   npm run build
   npx wrangler deploy --env production
   ```

---

## Option 2: Hardened Docker Compose (Node 24 LTS + PostgreSQL 16 + Redis 7)

`Dockerfile` runs Node 24 Alpine across `builder`, `migrator`, and minimal non-root `runner` (`astro:nodejs` UID 1001, read-only container filesystem, `no-new-privileges`, `cap_drop: ALL`).

1. **Create `.env` from `.env.example`** with strong unique secrets (`POSTGRES_PASSWORD`, `SESSION_SECRET`, `PII_ENCRYPTION_KEY`, `CLOUDFLARE_TURNSTILE_*`, `PUBLIC_SITE_URL=https://...`).
2. **Start Database, Redis, Automatic Migration & App:**
   ```bash
   docker compose up -d --build
   ```
   `migrate` automatically waits for healthy PostgreSQL and applies `prisma migrate deploy --schema=prisma/schema.postgresql.prisma` before `web` starts (`scripts/start-prod.mjs` validates all security env invariants before opening traffic).
3. **Bootstrap Initial Admin Account (One-Time):**
   ```bash
   docker compose --profile manual run --rm migrate node scripts/seed.mjs
   ```
   *(Or invoke `docker compose run --rm -e INITIAL_ADMIN_EMAIL=... -e INITIAL_ADMIN_PASSWORD=... migrate node scripts/seed.mjs`.)*

---

## Reverse Proxy, HTTPS & Retention Maintenance

- Place Nginx or Caddy in front of `127.0.0.1:${WEB_PORT:-4321}` terminating TLS 1.2/1.3 and forwarding `X-Forwarded-For` and `X-Forwarded-Proto: https` with `TRUST_PROXY=true` and `TRUST_PROXY_HOPS=1`.
- Schedule daily retention purge (`npm run db:purge` or `POST /api/admin/retention` from Super Admin dashboard) to enforce DPDP data retention limits.

---

## Encrypted Backups & Verification Restore

```bash
export BACKUP_ENCRYPTION_KEY="YourStrongBackupPassphrase16PlusChars"
./scripts/backup_db.sh
```
`backup_db.sh` enforces `umask 077` and streams `pg_dump | gzip | openssl enc -aes-256-cbc -pbkdf2 -iter 600000` directly to `./backups/*.sql.gz.enc` without ever writing plaintext SQL dumps to disk. Restore using `./scripts/restore_db.sh backups/sb_school_<timestamp>.sql.gz.enc`.
