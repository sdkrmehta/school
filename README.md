# S.B. PUBLIC SCHOOL — Official Web Platform
### Sindri, Arki, Khunti District, Jharkhand — PIN 835225
**Established:** 2016 &bull; **U-DISE Code:** 20230509904 &bull; **Classes:** Nursery to Class VIII &bull; **Curriculum:** Foundational & Middle School Framework  
**Principal:** Niraj Kumar Singh &bull; **Phone:** +91 6204458202, +91 7631085898  
**Key Features:** Day-Scholar Schooling, Residential Hostel Boarding (Classes I–VIII), Fleet Bus Transportation

---

## 1. Project Overview

This repository houses the full-stack SSR web application for **S.B. Public School**, built with **Astro 5 (`@astrojs/cloudflare` by default, or `@astrojs/node` via `BUILD_TARGET=node`)**, **TypeScript**, **React 19**, **Prisma ORM**, and **Zod**. Historical static HTML/CSS/JS archives remain preserved inside [legacy/](legacy/).

---

## 2. Key Capabilities

- **Institutional Design System:** WCAG 2.2 AA contrast-tuned color tokens (`tokens.css`, `global.css`), Poppins & Hind typography, skip-to-content navigation, and responsive mobile-first layouts.
- **Announcements Ticker & Live Notices:** `TopBar` pulls active, important, non-expired `Notice` records from Prisma (with Pause/Play control and `prefers-reduced-motion` support) linking directly to [/news](/news).
- **Dynamic Public Modules:**
  - `/news` and `/news/[slug]`: Live published news articles & official circulars with category filtering.
  - `/facilities`: Dedicated Hostel (`Classes I–VIII`) and Transport (`Nursery–Class VIII`) overview sections alongside interactive Hostel and Transport enquiry forms.
  - `/about`: Institutional overview, vision/mission pillars, and General Information summary table (U-DISE Code, Principal, address, phone numbers, and establishment year).
  - `/gallery` & `/academics`: Filterable event photo gallery with focus-trapped/touch-swipe lightbox, Principal profile, Faculty directory, and Class Toppers directory.
- **Public Forms with Bot & Spam Protection:** React islands for Admission, Contact, Hostel, and Transport enquiries with inline ARIA error validation, Cloudflare Turnstile verification (`PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`), IP rate limiting, 10-minute deduplication, and HTML-escaped email alerts via Resend.
- **Hardened Administration Portal (`/admin`):**
  - Fail-closed `SESSION_SECRET` enforcement in production, HMAC-SHA256 cookies (`HttpOnly`, `SameSite=Lax`, conditional `Secure`), WebCrypto PBKDF2-SHA256 (`100,000` iterations) password hashing with legacy `bcrypt` compatibility, dummy timing-equalized checks, and per-IP/account login rate limiting (`429`).
  - Database-backed `AdminSession` revocation on logout, password rotation, and account deactivation/role changes.
  - Role-based access control (`SUPER_ADMIN`, `ADMIN`, `STAFF`) enforced on every `/api/admin/*` route.
  - Complete CRUD management UIs for Enquiries (search, filter, pagination, notes), Bus Routes & Stops, News & Notices, Public Disclosures, School Settings, Change Password, and `SUPER_ADMIN` Users & Security Audit Logs.
- **Multi-Target Database & Production SEO:**
  - **Cloudflare Pages + D1 (`@prisma/adapter-d1` + WASM client):** Default `npm run build` output (`dist/_worker.js/`), with public pages degrading gracefully before D1 is attached.
  - **Local SQLite (`prisma/schema.prisma`)** for zero-setup local dev and automated integration testing.
  - **PostgreSQL (`prisma/schema.postgresql.prisma` + `prisma/migrations/`)** for Docker Compose / VPS deployments (`npm run build:node`) with non-root container hardening, `/api/health`, backup/restore scripts, `/robots.txt`, and dynamic `/sitemap.xml`.

---

## 3. Quickstart Guide

### Prerequisites
- Node.js 20+ (LTS)
- npm 10+

### 1. Install Dependencies & Configure Env
```bash
npm install
cp .env.example .env
```

### 2. Initialize & Seed Local Development Database
```bash
npx prisma db push
npx prisma generate
npm run db:seed
```
> When `INITIAL_ADMIN_PASSWORD` is omitted in development, `scripts/seed.mjs` provisions the initial `SUPER_ADMIN` (`admin@sbpublicschool.in` or `INITIAL_ADMIN_EMAIL`) with a randomly generated one-time password printed once in the terminal. Re-running `npm run db:seed` never resets existing administrator passwords.

### 3. Start Development Server
```bash
npm run dev
```
Visit `http://localhost:4321`.

---

## 4. Verification & Build Commands

```bash
# Type-check & Astro diagnostics
npx astro check

# Build production Cloudflare Pages SSR + client bundle (`dist/_worker.js/`)
npm run build

# Build standalone Node SSR bundle (used by Docker / VPS)
npm run build:node

# Run full unit & SSR security integration test suite (Vitest)
npm test
```

---

## 5. Documentation Index

- [Architecture & Specifications](docs/ARCHITECTURE.md)
- [Database Schema & ER Diagrams](docs/DATABASE.md)
- [Backend & Environment Setup](docs/BACKEND_SETUP.md)
- [Security Architecture & Safeguarding Manual](docs/SECURITY.md)
- [Production Deployment & Nginx Guide](docs/DEPLOYMENT.md)
- [School Administration Staff Manual](docs/ADMIN_GUIDE.md)
- [Image Manifest & Dimensions](docs/IMAGE_SOURCES.md)
- [Image Replacement Guide](docs/IMAGE_REPLACEMENT_GUIDE.md)
