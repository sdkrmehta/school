# Backend & Environment Setup Guide
## S.B. PUBLIC SCHOOL

This guide documents how to set up, configure, and operate the backend services for S.B. Public School.

---

## 1. Prerequisites
- **Node.js:** v20+ (LTS)
- **npm:** v10+
- **Database:** SQLite (local development) or PostgreSQL 16 (production Docker / server deployment)

---

## 2. Environment Variables Configuration

Copy `.env.example` to `.env` and fill in strong secrets:
```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL`: SQLite file path for local dev (`file:./dev.db`) or PostgreSQL connection string for production.
- `SESSION_SECRET`: Mandatory 32+ character random HMAC secret in production. Generate with:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `PUBLIC_SITE_URL`: Canonical origin used for CSRF origin verification, canonical tags, and `sitemap.xml`.
- `TRUST_PROXY`: Set `"true"` behind Nginx / Cloudflare / Caddy reverse proxies.
- `INITIAL_ADMIN_EMAIL` & `INITIAL_ADMIN_PASSWORD`: Used during initial bootstrap (`npm run db:seed`). In production, `INITIAL_ADMIN_PASSWORD` is mandatory (min 12 chars) if no admin user exists; re-running `seed.mjs` never resets existing admin passwords.
- `RESEND_API_KEY`, `SENDER_EMAIL`, `NOTIFICATION_EMAIL`: Resend transactional email configuration.
- `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` & `CLOUDFLARE_TURNSTILE_SECRET_KEY`: Optional Cloudflare Turnstile bot protection for public forms.

---

## 3. Database Initialization & Seeding

### Local Development (SQLite)
```bash
npx prisma db push
npx prisma generate
npm run db:seed
```

### Production (PostgreSQL)
```bash
npm run db:deploy
npm run db:seed
```

---

## 4. Admin Portal Access & Security
- **Login URL:** `/admin/login`
- First-time bootstrap reads `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD`. In local development without `INITIAL_ADMIN_PASSWORD`, `scripts/seed.mjs` generates a one-time random password and prints it once in the terminal.
- After logging in, use the **Change Password** panel in `/admin` or manage staff accounts in the **Admin Users** tab (`SUPER_ADMIN` only).

---

## 5. Development & Verification

```bash
npm run dev
npm test
ASTRO_TELEMETRY_DISABLED=1 npx astro check
npm run build
```

For production backups with Docker Compose, use `./scripts/backup_db.sh` (set `BACKUP_ENCRYPTION_KEY` for AES-256 encryption at rest) and `./scripts/restore_db.sh`.
