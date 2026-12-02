# Production Deployment & Hosting Guide
## S.B. PUBLIC SCHOOL

This guide covers deploying the S.B. Public School web platform cleanly and securely to production.

---

## Option 1: Cloudflare Pages + D1 (Default Build Target)

The default `npm run build` target uses `@astrojs/cloudflare` with [wrangler.toml](../wrangler.toml) (`nodejs_compat`) and Prisma's WASM edge client (`@prisma/adapter-d1`), emitting `dist/_worker.js/`, `dist/_routes.json`, and static assets directly into `dist/`.

Public pages render with verified static/fallback school information even before D1 is attached. Attach a **Cloudflare D1** database and set environment secrets to enable live `/news`, `/facilities` route lookups, form persistence, and `/admin`.

### Step 1: Cloudflare Pages Build Settings
When creating the project via **Workers & Pages -> Continue to Pages -> Connect to Git**:
- **Framework preset:** `Astro` (or `None`)
- **Build command:** `npm run build`
- **Build output directory:** `dist`

### Step 2: Create & Initialize D1 Database
```bash
npx wrangler d1 create sb-public-school-db
```
1. Because [wrangler.toml](../wrangler.toml) is present in the repository, Cloudflare Pages treats `wrangler.toml` as the source of truth for bindings (locking bindings in the Dashboard UI). Uncomment the `[[d1_databases]]` block in `wrangler.toml` and fill in your real `database_id` from the command above (or remove `wrangler.toml` if you prefer managing bindings and compatibility flags strictly in the Dashboard).
2. Apply schema DDL and seed the initial `SUPER_ADMIN` + `SchoolSettings` row:
```bash
npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_init.sql
INITIAL_ADMIN_EMAIL="admin@sbpublicschool.in" INITIAL_ADMIN_PASSWORD="REPLACE_WITH_STRONG_PASSWORD" npm run db:seed:d1
npx wrangler d1 execute sb-public-school-db --remote --file=prisma/d1_seed.sql
```
> Delete `prisma/d1_seed.sql` after seeding if desired (it is gitignored).

### Step 3: Set Cloudflare Pages Environment Variables & Secrets
- **Build-time & public variables** (`PUBLIC_SITE_URL`, `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`) should be set in **Pages -> Settings -> Build -> Variables and secrets** (so Astro/Vite inlines them during `npm run build`), and plaintext runtime vars can also be declared under `[vars]` in `wrangler.toml`.
- **Runtime secrets** (encrypted): configure via `npx wrangler pages secret put <NAME> --project-name=sb-public-school` or **Pages -> Settings -> Variables and secrets**:
  - `SESSION_SECRET` = 64-char random hex secret (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) — **required** for `/admin/login`
  - `NODE_ENV` = `production`
  - `PUBLIC_SITE_URL` = `https://sbpssindri.com`
  - `RESEND_API_KEY`, `NOTIFICATION_EMAIL`, `SENDER_EMAIL` *(optional for enquiry emails)*
  - `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`, `CLOUDFLARE_TURNSTILE_SECRET_KEY` *(optional for Turnstile CAPTCHA)*

Then trigger a deployment (or **Retry deployment**) and verify `https://sbpssindri.com/api/health` returns `{"status":"ok","database":"connected",...}`.

---

## Option 2: Docker Compose (VPS / Dedicated Server)

The repository also provides a hardened multi-stage [Dockerfile](../Dockerfile) (`BUILD_TARGET=node`, PostgreSQL Prisma client, non-root `astro` user, healthcheck) and [docker-compose.yml](../docker-compose.yml).

### Step 1: Clone Repository & Configure Environment
```bash
git clone https://github.com/sdkrmehta/school.git
cd school
cp .env.example .env
```

Edit `.env` and populate strong secrets (`docker compose` fails fast if required variables are unset):
```ini
NODE_ENV=production
PUBLIC_SITE_URL="https://sbpublicschool.in"
TRUST_PROXY="true"
ALLOW_INSECURE_LOCAL_HTTP="false"

POSTGRES_USER="sb_school_admin"
POSTGRES_PASSWORD="REPLACE_WITH_STRONG_RANDOM_DB_PASSWORD"
POSTGRES_DB="sb_public_school"

# 64+ hex characters: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET="REPLACE_WITH_64_HEX_CHARACTERS"

INITIAL_ADMIN_EMAIL="admin@sbpublicschool.in"
INITIAL_ADMIN_PASSWORD="REPLACE_WITH_STRONG_12_PLUS_CHAR_PASSWORD"

NOTIFICATION_EMAIL="admissions@sbpublicschool.in"
SENDER_EMAIL="admissions@sbpublicschool.in"
RESEND_API_KEY="re_..."

PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY="0x..."
CLOUDFLARE_TURNSTILE_SECRET_KEY="0x..."
```

### Step 2: Build and Launch Containers
```bash
docker compose up -d --build
```
> By default `docker-compose.yml` binds `127.0.0.1:4321:4321` for loopback reverse proxying via Nginx/Caddy, and keeps PostgreSQL (`5432`) strictly internal to `school-network`.

### Step 3: Run Tracked PostgreSQL Migrations & Initial Seed
```bash
docker compose exec web npm run db:deploy
docker compose exec web npm run db:seed
docker compose exec web node -e "fetch('http://127.0.0.1:4321/api/health').then(r=>r.json()).then(console.log)"
```

---

## Option 3: Nginx Reverse Proxy & SSL

Create `/etc/nginx/sites-available/sbpublicschool.in`:
```nginx
server {
    listen 80;
    server_name sbpublicschool.in www.sbpublicschool.in;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name sbpublicschool.in www.sbpublicschool.in;

    # Immutable cache for hashed build assets
    location /_astro/ {
        proxy_pass http://127.0.0.1:4321;
        proxy_set_header Host $host;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Moderate cache for optimized school images
    location /images/ {
        proxy_pass http://127.0.0.1:4321;
        proxy_set_header Host $host;
        add_header Cache-Control "public, max-age=86400";
    }

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

Enable Nginx config and issue TLS certificates with Certbot:
```bash
sudo ln -s /etc/nginx/sites-available/sbpublicschool.in /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d sbpublicschool.in -d www.sbpublicschool.in
```

---

## Option 4: Database Backups & Restore

Create an encrypted compressed backup (recommended via daily cron):
```bash
BACKUP_ENCRYPTION_KEY="your-strong-passphrase" ./scripts/backup_db.sh
```

Restore from backup on staging/recovery:
```bash
BACKUP_ENCRYPTION_KEY="your-strong-passphrase" ./scripts/restore_db.sh backups/sb_school_YYYYMMDD_HHMMSS.sql.gz.enc
```
