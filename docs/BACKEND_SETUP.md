# Backend & Environment Setup Guide
## S.B. PUBLIC SCHOOL (v2.0)

This guide documents how to set up, configure, and operate the backend services for S.B. Public School.

---

## 1. Prerequisites
- **Node.js:** v18.17.0+ (Tested on Node v20 & v24)
- **npm:** v9.0.0+
- **Database:** SQLite (included by default) or PostgreSQL (v14+) for production.

---

## 2. Environment Variables Configuration

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### Environment Variables Reference:

```ini
# ── Server & Runtime ──────────────────────────────────────────
PORT=4321
HOST=0.0.0.0
NODE_ENV=development
ASTRO_TELEMETRY_DISABLED=1

# ── Database Connection ───────────────────────────────────────
# Development (SQLite - Zero Configuration):
DATABASE_URL="file:./dev.db"

# Production (PostgreSQL):
# DATABASE_URL="postgresql://sb_user:YourSecurePassword@localhost:5432/sb_school?schema=public"

# ── Authentication & Security ─────────────────────────────────
# 32+ character high-entropy secret string for HMAC session signing
SESSION_SECRET="sb-school-dev-secret-key-32chars-minimum-security-token-xyz"

# ── Email Service Provider (Optional in Dev) ───────────────────
# Options: 'resend' | 'smtp' | 'console'
EMAIL_PROVIDER="console"

# Resend API Key (when EMAIL_PROVIDER=resend)
RESEND_API_KEY=""

# SMTP Settings (when EMAIL_PROVIDER=smtp)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="notifications@sbpublicschool.in"
SMTP_PASS=""
SMTP_FROM="S.B. Public School <info@sbpublicschool.in>"

# Notification Recipients
ADMIN_NOTIFICATION_EMAIL="admissions@sbpublicschool.in"

# ── Spam Protection (Optional) ────────────────────────────────
# Cloudflare Turnstile keys
TURNSTILE_SITE_KEY=""
TURNSTILE_SECRET_KEY=""
```

---

## 3. Database Initialization & Seeding

### Step 1: Push Schema to Database
```bash
npx prisma db push
```

### Step 2: Generate Prisma Client
```bash
npx prisma generate
```

### Step 3: Populate Initial Seed Records
Run the automated seed script to populate default admin credentials, baseline bus routes, news articles, official notices, and mandatory disclosure documents:
```bash
node scripts/seed.mjs
```

---

## 4. Default Administrative Account

Upon running `scripts/seed.mjs`, the following master administrator is provisioned:

- **Login URL:** `/admin/login`
- **Username / Email:** `admin@sbpublicschool.in`
- **Default Password:** `AdminPass2025!`
- **Role:** `SUPER_ADMIN`

> [!WARNING]
> Change the default administrator password immediately after initial deployment using the Admin Dashboard or by generating a new bcrypt hash.

---

## 5. Development Server

Start the Astro SSR development server:
```bash
npm run dev
```

Visit the application at: `http://localhost:4321`

---

## 6. Running Automated Tests

Run the full Vitest unit test suite (validation schemas, password hashing, session tokens):
```bash
npm test
```
