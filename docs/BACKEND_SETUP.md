# Backend & Environment Setup Guide
## S.B. PUBLIC SCHOOL

This guide documents setup, environment configuration, and security verification for the S.B. Public School backend across local development, Node 24/Docker/PostgreSQL/Redis, and Cloudflare Workers/D1.

---

## 1. Prerequisites
- **Node.js:** v24 LTS (`>= 22.0.0` supported)
- **npm:** v10+
- **Databases & Cache:**
  - Development: SQLite (`file:./dev.db`)
  - Production Node: PostgreSQL 16 + Redis 7 (`docker-compose.yml`)
  - Edge / Serverless: Cloudflare D1 + Upstash Redis REST (or D1 `RateLimitBucket`)

---

## 2. Environment Variables Configuration

Copy `.env.example` to `.env` and fill in strong values:
```bash
cp .env.example .env
```

Generate independent random cryptographic secrets (`>= 32` bytes each):
```bash
node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('PII_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```

Key environment variables:
- `DATABASE_URL`: Local SQLite (`file:./dev.db`) or PostgreSQL URL (`postgresql://...?sslmode=require`).
- `SESSION_SECRET`: Mandatory random HMAC key (`>= 32` chars) used to sign sessions and CSRF tokens.
- `PII_ENCRYPTION_KEY`: Mandatory distinct random key (`>= 32` chars) for AES-256-GCM encryption of stored PII and TOTP secrets.
- `PII_INDEX_KEY`: Optional distinct key for HMAC blind indexes (`emailHash`, `phoneHash`). Derived via domain separation from `PII_ENCRYPTION_KEY` if omitted.
- `PUBLIC_SITE_URL` & `TRUSTED_ORIGINS`: Canonical `https://` origin(s) enforced by Origin/CSRF protection and WebAuthn (`RP_ID`).
- `REDIS_URL` / `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` / `RATE_LIMIT_BACKEND`: Shared distributed rate-limiting backend (required in production; fail-closed on failure).
- `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` & `CLOUDFLARE_TURNSTILE_SECRET_KEY`: Required Cloudflare Turnstile credentials (fail-closed in production).
- `TURNSTILE_DEV_BYPASS`: Development-only (`"true"` only when `NODE_ENV !== "production"`). Rejected unconditionally in production.
- `TRUST_PROXY`, `TRUST_PROXY_HOPS`, `TRUSTED_PROXY_IPS`: Controls right-to-left proxy hop parsing in `getClientIp`.
- `RETENTION_DAYS_ADMISSION` (`730`), `RETENTION_DAYS_CONTACT` (`365`), `RETENTION_DAYS_FACILITY` (`365`), `AUDIT_LOG_RETENTION_DAYS` (`365`): Data retention lifecycles.

---

## 3. Database Initialization & Seeding

### Local Development (SQLite)
```bash
npx prisma db push
npx prisma generate
npm run db:seed
```
Set `SEED_DEMO_DATA=true` strictly in non-production development if sample news articles are desired.

### Production (PostgreSQL)
```bash
npm run db:deploy
INITIAL_ADMIN_EMAIL="admin@sbpublicschool.in" INITIAL_ADMIN_PASSWORD="StrongPassword#2026!" NODE_ENV=production npm run db:seed
```
Re-running `db:seed` is non-destructive and preserves existing admin users and settings.

---

## 4. Admin Portal Access, MFA & Account Recovery
- **Login URL:** `/admin/login`
- **Password Reset URL:** `/admin/forgot-password` (delivers 20-minute single-use `#token=` link via `emailService`)
- All `SUPER_ADMIN` accounts must enroll TOTP MFA (or a WebAuthn passkey) in **Security & MFA** before accessing `/api/admin/users`, `/api/admin/settings`, `/api/admin/audit-logs`, retention purge, or unmasked single-record enquiries.

---

## 5. Development, Purge & Backup Commands

```bash
npm run dev
npm test
ASTRO_TELEMETRY_DISABLED=1 npx astro check
npm run build
npm run build:node
npm run db:purge
BACKUP_ENCRYPTION_KEY="StrongBackupPassphrase16+" ./scripts/backup_db.sh
```
