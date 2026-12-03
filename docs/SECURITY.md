# Security Architecture & Safeguarding Manual
## S.B. PUBLIC SCHOOL

**Compliance Alignment Targets:** OWASP Top 10, Digital Personal Data Protection (DPDP) Principles, Child Safeguarding Best Practices

---

## 1. Security Architecture Layers

1. **Middleware & Transport (`src/middleware.ts`):**
   - Applies `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Content-Security-Policy` (`frame-ancestors 'none'`), and HTTPS `Strict-Transport-Security`.
   - Sets `Cache-Control: no-store, no-cache, must-revalidate, private` on `/admin*` and `/api/*`.
   - Verifies `Origin` dynamically against runtime `url.origin`, `PUBLIC_SITE_URL`, and `TRUST_PROXY=true` `X-Forwarded-Host` on all `POST`/`PUT`/`PATCH`/`DELETE` `/api/*` requests (closing CSRF gaps even for `application/json`).
2. **Authentication & Sessions (`src/services/authService.ts`):**
   - Passwords hashed with `bcryptjs` (cost factor 12); `verifyDummyPassword` equalizes missing/inactive account timings.
   - `getSessionSecret()` fails closed in `NODE_ENV=production` if unset, `< 32` characters, or equal to known placeholder strings.
   - Tokens use `base64url` JSON payload `{ userId, email, tv, jti, expiresAt }` signed with HMAC-SHA256 (`crypto.timingSafeEqual`).
   - Every login persists a SHA-256 `tokenHash` in `AdminSession` (12-hour TTL). Logout, password change, role changes, and deactivation revoke sessions and increment `tokenVersion` immediately.
   - Per-IP and per-account+IP sliding-window rate limiting on `/api/auth/login` returns `429` + `Retry-After`.
3. **Role-Based Access Control (`hasRequiredRole`):**
   - `STAFF`: Enquiry read & status triage (`/api/admin/enquiries`).
   - `ADMIN`: Staff permissions + CMS (`routes`, `news`, `documents`, `settings`).
   - `SUPER_ADMIN`: All admin permissions + Admin User provisioning/deactivation (`/api/admin/users`) and Security Audit Logs (`/api/admin/audit-logs`).
4. **Input Validation, XSS & Child Privacy:**
   - All `/api/*` inputs parsed via `parseJsonRequest` (enforcing `application/json`, byte-size limits, `400` on malformed JSON) and validated with strict Zod schemas (`src/lib/validation.ts`).
   - External/attachment URLs validated with `isSafeHref` (`https://`, `http://`, or relative `/path`; `javascript:`/`data:` rejected with `400`).
   - Email alerts (`emailService.ts`) HTML-escape all parent/student fields and never print PII to stdout in production.
   - `AuditLog` entries never record minor student names or contact PII.
   - Cloudflare Turnstile verification (`turnstileService.ts`) is enforced server-side whenever `CLOUDFLARE_TURNSTILE_SECRET_KEY` is configured, paired with per-IP rate limits and 10-minute duplicate suppression on public forms.

---

## 2. Production Security Checklist

- [ ] Generate a random 64-character `SESSION_SECRET` (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
- [ ] Set a strong `INITIAL_ADMIN_PASSWORD` (`>= 12` chars) or rotate the initial admin password via `/admin` -> **My Password** immediately after seeding.
- [ ] Run behind HTTPS with `NODE_ENV=production`, `TRUST_PROXY=true`, and `ALLOW_INSECURE_LOCAL_HTTP=false`.
- [ ] Configure `RESEND_API_KEY` + verified `SENDER_EMAIL` and `CLOUDFLARE_TURNSTILE_*` keys in `.env`.
- [ ] Schedule daily encrypted DB backups with `scripts/backup_db.sh`.
- [ ] Verify written parental consent records for published campus/student event photos and confirm statutory documents before flipping `isPublished=true` in **Disclosures**.
