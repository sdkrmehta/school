# Production Deployment & Hosting Guide
## S.B. PUBLIC SCHOOL

The platform supports three deployment targets:
1. **Cloudflare Pages + D1** (`wrangler.toml`, default `npm run build` producing `./dist` + `./dist/_worker.js`).
2. **Cloudflare Workers + D1** (`wrangler.workers.toml`, `npm run build:workers`).
3. **Docker Compose + Node.js 24 LTS + PostgreSQL 16 + Redis 7** (`BUILD_TARGET=node`, `Dockerfile`, `docker-compose.yml`).

---

## Option 1: Cloudflare Pages / Workers + D1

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
3. **Configure Production Environment Variables / Encrypted Secrets (Pages Settings or Workers Secrets):**
   - Required in Production:
     - `SESSION_SECRET` (>= 32 random chars)
     - `PII_ENCRYPTION_KEY` (>= 32 random chars, distinct from `SESSION_SECRET`)
     - `CLOUDFLARE_TURNSTILE_SECRET_KEY`
     - `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`
     - `RESEND_API_KEY` (if sending email notifications)
     - `DB` D1 binding pointing to `sb-public-school-db` (`79b63d9c-81ae-4d0c-ae68-f488d60a9cad`)
   - For standalone Cloudflare Workers, set secrets via Wrangler:
     ```bash
     npx wrangler secret put --config wrangler.workers.toml --env production SESSION_SECRET
     npx wrangler secret put --config wrangler.workers.toml --env production PII_ENCRYPTION_KEY
     npx wrangler secret put --config wrangler.workers.toml --env production CLOUDFLARE_TURNSTILE_SECRET_KEY
     npx wrangler secret put --config wrangler.workers.toml --env production PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY
     npx wrangler secret put --config wrangler.workers.toml --env production RESEND_API_KEY
     # Optional for Workers Redis REST rate limiting (otherwise D1 RateLimitBucket is used automatically):
     npx wrangler secret put --config wrangler.workers.toml --env production UPSTASH_REDIS_REST_URL
     npx wrangler secret put --config wrangler.workers.toml --env production UPSTASH_REDIS_REST_TOKEN
     ```
4. **Build & Deploy:**
   - **Cloudflare Pages (Git Integration or CLI):**
     `npm run build` compiles Astro + `@astrojs/cloudflare` and runs `scripts/finalize-cloudflare-pages.mjs` to output static assets, `_headers`, `_routes.json`, and `_worker.js` inside `./dist`:
     ```bash
     npm run build
     npx wrangler pages deploy dist --project-name school-website
     ```
   - **Standalone Cloudflare Workers (Alternative):**
     ```bash
     npm run build:workers
     npx wrangler deploy --config wrangler.workers.toml --env production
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
