# System Architecture & Technical Specifications
## S.B. PUBLIC SCHOOL — Web Application Platform (v2.0)

**Institution:** S.B. Public School  
**Location:** Sindri, Arki, Khunti District, Jharkhand — 835225  
**Established:** 2016  
**U-DISE Code:** 20230509904  
**Principal:** Niraj Kumar Singh  
**Phone:** +91 6204458202, +91 7631085898  
**Grades:** Nursery to Class VIII  
**Curriculum Framework:** Structured Foundational & Middle School Curriculum  
**Facilities:** Day-Scholar Schooling, Residential Hostel Boarding, Fleet Bus Transportation  

---

## 1. Architectural Philosophy & Overview

The S.B. Public School web platform is engineered as a modern, unified full-stack application replacing the legacy static site. It balances institutional elegance, accessibility, and high performance with deep administrative functionality.

```mermaid
graph TD
    User([Parent / Student / Visitor]) -->|HTTPS / WebP / SSR| Cloudflare[Cloudflare CDN & Edge Security]
    Cloudflare -->|Dynamic Requests| AstroApp[Astro SSR Node.js Server]
    
    subgraph Frontend [Presentation Layer - Astro 5 & React 19]
        AstroPages[Astro Static & Dynamic Pages]
        ReactForms[React Interactive Islands: Admission, Hostel, Transport, Contact]
        ReactGallery[Filterable Photo Gallery with Lightbox]
        AdminUI[Admin Dashboard React SPA]
    end

    subgraph Backend [Application & API Layer]
        AstroEndpoints[Astro Server API Routes: /api/*]
        ZodValidation[Zod Request Validation]
        AuthService[Auth & Session Service - Bcrypt + HttpOnly Cookies]
        EmailService[Email Dispatcher - Resend / SMTP]
        AuditService[Security & Compliance Audit Logger]
    end

    subgraph Persistence [Data Layer - Dual Environment]
        Prisma[Prisma ORM Client]
        DevDB[(SQLite dev.db - Zero Dependency Dev)]
        ProdDB[(PostgreSQL Database - Production Docker/Managed)]
    end

    AstroApp --> Frontend
    Frontend --> Backend
    Backend --> Prisma
    Prisma --> DevDB
    Prisma --> ProdDB
```

---

## 2. Technology Stack Selection Rationale

### A. Frontend Layer
- **Astro (v5):** Chosen for its "Islands Architecture" (zero client JS by default for content pages like Home, About, Academics, Facilities), ensuring lightning-fast load times even on slow 2G/3G mobile networks in rural Jharkhand.
- **Modern CSS & Custom Design Tokens:** Built with clean native CSS tokens (`--color-primary: #16213E`, `--color-crimson: #B5122B`, `--color-saffron: #E05A18`), avoiding the bloat of external CSS utilities while guaranteeing strict WCAG AA contrast compliance and reduced-motion support.
- **React (v19):** Applied strictly to interactive UI islands:
  - Admission, Contact, Hostel, and Transport enquiry forms with live validation.
  - Interactive photo gallery with responsive filtering and keyboard-driven lightbox.
  - Administrative dashboard single-page application.
- **Responsive Images:** WebP format images generated with sharp, lazy-loaded with aspect ratios to eliminate Cumulative Layout Shift (CLS).

### B. Backend Layer
- **Astro SSR (Node.js Adapter):** Full server-side rendering capability with API routes at `/api/enquiries/*`, `/api/auth/*`, and `/api/admin/*`.
- **TypeScript:** Enforces end-to-end type safety between database models, API payloads, form schemas, and UI components.
- **Zod:** Runtime schema validation for all incoming HTTP requests, preventing invalid submissions and malformed data from reaching the database.
- **Session Authentication & MFA:** `HttpOnly`, `SameSite=Lax` (always `Secure` in production) signed cookies using SHA-256 HMAC, Argon2id (Node 24 LTS) / WebCrypto PBKDF2-SHA256 (`100,000` iterations on Workers) password hashing with progressive re-hashing, TOTP/WebAuthn passkey MFA, double-submit `X-CSRF-Token`, and distributed Redis/D1/PostgreSQL rate limiting.
- **Email Service:** Dual adapter supporting transactional email APIs (Resend) with fallback to standard SMTP (Gmail/Google Workspace / Zoho / AWS SES) and safe console-mode logging for development.

### C. Database Layer
- **Prisma ORM (v6):** Type-safe database queries, schema migrations, and relational joins.
- **Dual Database Strategy:**
  - **Local Development & Unit Testing:** Local SQLite (`file:./dev.db`), allowing any developer to clone and run the application with zero external database installation or credentials.
  - **Production Deployment:** PostgreSQL schema (`prisma/schema.postgresql.prisma`) optimized with foreign keys, compound indexes, and ACID transactions for multi-user concurrency and scalability.

---

## 3. Directory Structure

```
sb-public-school/
├── .env.example                  # Environment configuration template
├── .gitignore                    # Git exclusion rules
├── Dockerfile                    # Multi-stage production container build
├── README.md                     # Project documentation
├── astro.config.mjs              # Astro SSR & React integration config
├── dev.db                        # SQLite local development database
├── docker-compose.yml            # Docker orchestration with PostgreSQL
├── package.json                  # Dependencies & scripts
├── tsconfig.json                 # Strict TypeScript configuration
├── docs/                         # Comprehensive engineering manuals
│   ├── ADMIN_GUIDE.md            # School staff operations manual
│   ├── ARCHITECTURE.md           # System architecture (this document)
│   ├── BACKEND_SETUP.md          # Setup and environment configuration
│   ├── DATABASE.md               # Database schema and relational documentation
│   ├── DEPLOYMENT.md             # Production hosting and VPS setup
│   ├── IMAGE_REPLACEMENT_GUIDE.md# Guidelines for uploading real photos
│   ├── IMAGE_SOURCES.md          # Image manifest and dimensions
│   └── SECURITY.md               # Threat model and security policies
├── prisma/
│   ├── schema.prisma             # SQLite schema (Local development)
│   └── schema.postgresql.prisma  # PostgreSQL schema (Production)
├── public/                       # Static public assets
│   ├── favicon.png               # School crest icon
│   └── images/
│       ├── branding/logo.png     # Official school crest
│       └── placeholders/         # 26 Sharp-generated WebP binary images
├── scripts/                      # Utility scripts
│   ├── generate_placeholder_images.js
│   ├── init_dirs.js
│   └── seed.mjs                  # Database seed script
├── src/
│   ├── components/               # UI components
│   │   ├── common/TopBar.astro   # Single-line notice marquee & contact bar
│   │   ├── dashboard/AdminDashboardApp.tsx # Full administration portal
│   │   ├── forms/                # Interactive React forms with Zod validation
│   │   │   ├── AdmissionForm.tsx
│   │   │   ├── ContactForm.tsx
│   │   │   ├── HostelForm.tsx
│   │   │   └── TransportForm.tsx
│   │   ├── gallery/GalleryGrid.tsx # Filterable gallery with lightbox
│   │   └── layout/
│   │       ├── Header.astro      # Main navigation & mobile drawer
│   │       └── Footer.astro      # Unified 4-column institutional footer
│   ├── config/school.ts          # Central source of truth for institutional facts
│   ├── db/prisma.ts              # Singleton PrismaClient
│   ├── layouts/BaseLayout.astro  # HTML5 skeleton with SEO & Schema.org JSON-LD
│   ├── lib/validation.ts         # Zod schemas for all forms & endpoints
│   ├── pages/                    # Astro SSR routes
│   │   ├── 404.astro
│   │   ├── about.astro
│   │   ├── academics.astro
│   │   ├── accessibility.astro
│   │   ├── admissions.astro
│   │   ├── contact.astro
│   │   ├── facilities.astro
│   │   ├── gallery.astro
│   │   ├── hostel.astro          # Dedicated Hostel Facilities page
│   │   ├── index.astro           # Flagship institutional homepage
│   │   ├── privacy-policy.astro
│   │   ├── safeguarding.astro
│   │   ├── student-life.astro
│   │   ├── transport.astro       # Dedicated School Transportation page
│   │   ├── admin/                # Secure Administration Portal
│   │   │   ├── index.astro
│   │   │   └── login.astro
│   │   ├── api/                  # Backend REST API Endpoints
│   │   │   ├── admin/
│   │   │   │   ├── documents.ts
│   │   │   │   ├── enquiries.ts
│   │   │   │   ├── news.ts
│   │   │   │   └── routes.ts
│   │   │   ├── auth/
│   │   │   │   ├── login.ts
│   │   │   │   ├── logout.ts
│   │   │   │   └── me.ts
│   │   │   └── enquiries/
│   │   │       ├── admission.ts
│   │   │       ├── contact.ts
│   │   │       ├── hostel.ts
│   │   │       └── transport.ts
│   │   └── news/
│   │       ├── [slug].astro
│   │       └── index.astro
│   ├── services/                 # Backend business logic
│   │   ├── auditService.ts       # Compliance & audit logging
│   │   ├── authService.ts        # Bcrypt authentication & session signing
│   │   └── emailService.ts       # Transactional notifications
│   └── styles/
│       ├── global.css            # Base styles, typography, buttons, utilities
│       └── tokens.css            # Design tokens (colors, font, spacing)
└── tests/
    └── unit/
        ├── auth.test.ts          # Unit tests for passwords, tokens, cookies
        └── validation.test.ts    # Unit tests for Zod schemas
```

---

## 4. Key Workflows & Information Architectures

### A. Admission Enquiry Lifecycle
1. Parent fills out `<AdmissionForm client:load />` at `/admissions` or `#apply` on homepage.
2. Form submits JSON payload to `POST /api/enquiries/admission`.
3. Server parses and validates request using `admissionEnquirySchema`.
4. If valid:
   - Record created in database (`AdmissionEnquiry` table) with status `PENDING`.
   - `AuditLog` entry created recording submission IP and timestamp.
   - Confirmation email dispatched to parent (if email provided).
   - Alert email dispatched to school admissions desk (`admissions@sbpublicschool.in`).
5. Staff accesses `/admin`, reviews applicant details, marks status `CONTACTED` or `ADMITTED`, and adds administrative notes.

### B. Dedicated Hostel & Transport Enquiry Systems
- Separate specialized forms (`HostelForm` and `TransportForm`) capture specific operational details (e.g. outstation village location, boarding questions, morning pickup road junctions).
- Saved in `FacilityEnquiry` table with typed discriminator (`facilityType = 'HOSTEL' | 'TRANSPORT'`).
- Staff can query and filter inquiries by facility type in `/admin`.

### C. Statutory Compliance Document Registry
- Administrators can track statutory certificates and references in the `PublicDocument` table via the **Disclosures** tab in `/admin` (`/api/admin/documents`).
- Core school identifiers (`General Information`: U-DISE Code, Principal, address, contacts, and establishment year) are published on `/about`.
