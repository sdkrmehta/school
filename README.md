# S.B. PUBLIC SCHOOL — Official Web Platform (v2.0)
### Sindri, Arki, Khunti District, Jharkhand — PIN 835210
**Established:** 2014 &bull; **Classes:** Nursery to Class VIII &bull; **Curriculum:** CBSE Aligned  
**Key Features:** Day-Scholar Schooling, Residential Hostel Boarding, Fleet Bus Transportation  

---

## 1. Project Overview

This repository houses the complete full-stack web application for **S.B. Public School**, completely redesigning and re-engineering the legacy static HTML website into a modern, secure, responsive, and production-ready educational platform.

Built using **Astro 5 (SSR)**, **TypeScript**, **React 19**, and **Prisma ORM**, the platform combines institutional elegance inspired by premier boarding schools with robust backend data management and strict compliance with Central Board of Secondary Education (CBSE) Appendix-IX mandatory disclosure directives.

---

## 2. Key Capabilities & Highlights

- **Institutional Design System:** Tailored color palette (Navy `#16213E`, Crimson `#B5122B`, Saffron `#E05A18`, Warm Background `#F7F5F0`), elegant typography (Poppins & Hind), and responsive components with WCAG 2.1 AA accessibility compliance.
- **Top Marquee Ticker:** Single-line announcement ticker displaying urgent notifications, admissions alerts, and circulars with smooth pause-on-hover interaction.
- **Flagship Homepage:** Hero campus imagery, 10+ years excellence statistics, 4-step admission process roadmap, principal's institutional commitment, and centered photo gallery preview.
- **Dedicated Hostel Facilities Page (`/hostel`):** In-depth boarding guide covering dormitories, wholesome nutrition, daily schedules, supervised evening study halls, FAQs, and dedicated online boarding enquiry.
- **Dedicated School Transportation Page (`/transport`):** Real-time bus route tables, stops, pickup and drop schedules, safety guidelines, and online transport registration.
- **Interactive Forms with Zod Validation:** Fully validated React islands for Admissions, General Contact, Hostel Inquiries, and Bus Transport requests.
- **Filterable Photo Gallery (`/gallery`):** Category-filtered gallery (Campus, Academics, Hostel, Transport, Sports, Activities) with a responsive lightbox supporting keyboard shortcuts (`ArrowLeft`, `ArrowRight`, `Escape`).
- **CBSE Mandatory Public Disclosure (`/mandatory-disclosure`):** Complete Appendix-IX regulatory framework with document download links, affiliation information, safety certificates, and infrastructure tables.
- **Secure Administration Command Center (`/admin`):**
  - Session authentication with HttpOnly cookies, SHA-256 HMAC signatures, and 12-round bcrypt password hashing.
  - Review, update, and annotate admission applications (`PENDING`, `CONTACTED`, `ADMITTED`, `CLOSED`).
  - Filter and manage dedicated Hostel and Transport inquiries.
  - Create and manage bus routes and individual stops in real time.
  - Publish news articles and circular notices with "NEW" announcement badges.
  - Manage public disclosure documents.
  - Immutable audit logs capturing admin actions, IP addresses, and timestamps.
- **Dual-Database Architecture:**
  - **Local Development:** SQLite (`file:./dev.db`) for instant zero-dependency execution and automated tests.
  - **Production:** PostgreSQL schema (`prisma/schema.postgresql.prisma`) with Docker Compose orchestration.
- **Visual Assets:** 26 custom-generated WebP binary images (`public/images/placeholders/`) with replacement guides and manifests.
- **Preserved Legacy Code:** Original HTML, CSS, JS, and images backed up safely in `c:\Projects\school\legacy\`.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Framework & SSR** | Astro v5 (Node.js adapter `@astrojs/node` in `server` mode) |
| **Language** | TypeScript (Strict mode with `@/*` path aliases) |
| **Interactive UI** | React 19 (Hydrated on-demand with `client:load`) |
| **Styling & Tokens** | Native CSS Custom Properties (`tokens.css`, `global.css`) |
| **Database & ORM** | Prisma ORM v6 (SQLite dev / PostgreSQL prod) |
| **Validation** | Zod v3 |
| **Security & Auth** | bcryptjs, cookie, crypto HMAC SHA-256 |
| **Email Service** | Resend API / SMTP / Safe Console Fallback |
| **Testing** | Vitest v3 (17 Unit Tests) |
| **Containerization** | Docker (Multi-stage build) & Docker Compose |

---

## 4. Quickstart Guide

### Prerequisites
- Node.js 18+ (Node 20 or 24 recommended)
- npm 9+

### 1. Installation
```bash
npm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(By default, `.env` points to `file:./dev.db` which requires zero setup).*

### 3. Initialize & Seed Database
```bash
npx prisma db push
node scripts/seed.mjs
```

### 4. Start Development Server
```bash
npm run dev
```
Open [http://localhost:4321](http://localhost:4321) in your browser.

---

## 5. Automated Tests & Quality Verification

Run the automated test suite:
```bash
npm test
```
All 17 unit tests verify:
- Indian mobile number validation (`phoneSchema`).
- Email normalization and validation (`emailSchema`).
- Admission application schema (`Nursery` to `Class VIII` constraints).
- Contact message length and format checks.
- Facility enquiry schemas (`HOSTEL` & `TRANSPORT`).
- Administrator login credentials schema.
- Password hashing and verification with 12 bcrypt salt rounds.
- Session token HMAC signing, tamper detection, and decoding.
- HttpOnly cookie serialization and logout expiry.

To verify TypeScript and Astro components:
```bash
npx astro check
```

To build for production:
```bash
npm run build
```

---

## 6. Default Administrative Credentials

- **Portal URL:** `http://localhost:4321/admin/login`
- **Email:** `admin@sbpublicschool.in`
- **Password:** `AdminPass2025!`
- **Role:** `SUPER_ADMIN`

*(Rotate password upon production deployment).*

---

## 7. Documentation Index

- [Architecture & Specifications](docs/ARCHITECTURE.md)
- [Database Schema & ER Diagrams](docs/DATABASE.md)
- [Backend & Environment Setup](docs/BACKEND_SETUP.md)
- [Security Architecture & Audit Guide](docs/SECURITY.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
- [School Administration Staff Manual](docs/ADMIN_GUIDE.md)
- [Image Manifest & Dimensions](docs/IMAGE_SOURCES.md)
- [Image Replacement Guide](docs/IMAGE_REPLACEMENT_GUIDE.md)
