# Security Architecture & Safeguarding Manual
## S.B. PUBLIC SCHOOL

**Compliance Alignment Targets:** OWASP ASVS / Top 10, Digital Personal Data Protection (DPDP) Act 2023 Principles (especially children's personal data & verifiable parental consent), Child Safeguarding Best Practices.

---

## 1. Security Architecture Layers

1. **Middleware, Origin/CSRF & Content Security Policy (`src/middleware.ts`, `astro.config.mjs`, `public/_headers`):**
   - **Strict Origin & Fetch Metadata Enforcement:** All `POST`, `PUT`, `PATCH`, and `DELETE` requests to `/api/*` validate `Sec-Fetch-Site`, reject missing/`null` `Origin` (when `Referer` is also absent), and allow only canonical `PUBLIC_SITE_URL` / `TRUSTED_ORIGINS` (never derived from client-controllable `X-Forwarded-Host`).
   - **Signed Double-Submit CSRF Tokens (`sb_csrf_token` + `X-CSRF-Token`):** All authenticated `/api/admin/*` and `/api/auth/*` mutations enforce HMAC-SHA256 CSRF tokens bound to `uid:<adminUserId>` (or `'anon'` strictly for pre-auth endpoints like login/forgot-password).
   - **Content Security Policy without `unsafe-inline` Scripts:** Uses Astro 7 native SHA-256 script hashing (`security.csp`) plus strict fallback CSP (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, restricted to Cloudflare Turnstile and configured static/font origins).
   - **HTTP Security Headers:** Enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy`, `no-referrer` on password-reset views (`strict-origin-when-cross-origin` elsewhere), production HTTPS `Strict-Transport-Security`, and `Cache-Control: no-store` across `/admin*` and `/api/*`.

2. **Authentication, Password Security & Session Lifecycle (`src/services/authService.ts`):**
   - **Password Hashing:** Uses **Argon2id** (`64 MiB`, `timeCost: 3`, `parallelism: 1`) on Node.js 24 LTS, **WebCrypto PBKDF2-SHA256 (`100,000` iterations)** in Cloudflare Workers runtime, and supports verifying legacy bcrypt hashes with **progressive transparent re-hashing** on successful login (`passwordRehashedAt`).
   - **Password Complexity:** Administrative passwords, resets, and user provisioning enforce minimum 12 characters containing uppercase, lowercase, numeric digit, and special character.
   - **Expiring Single-Use Password Reset (`src/pages/api/auth/forgot-password.ts`, `reset-password.ts`):** Issues 256-bit cryptographically random tokens stored exclusively as SHA-256 digests (`PasswordResetToken`) with 20-minute TTL, delivered in URL fragment `#token=` (preventing proxy/Referer leakage), anti-enumeration uniform responses, and atomic single-use consumption.
   - **Session Integrity & Revocation:** `AdminSession` persists SHA-256 session digests with `12h` absolute expiry, `4h` idle timeout, rotation via `POST /api/auth/refresh`, strict `HttpOnly; SameSite=Lax; Secure` production cookies (downgrade forbidden in production), and full multi-session revocation upon logout, password change, password reset, deactivation, role change, or admin MFA reset.

3. **Multi-Factor Authentication & Passkeys (`src/services/mfaService.ts`, `src/services/webauthnService.ts`):**
   - **TOTP (RFC 6238):** WebCrypto HMAC-SHA1 with encrypted TOTP secrets at rest (`AES-256-GCM`) and `totpLastUsedStep` replay protection.
   - **WebAuthn Passkeys:** `@simplewebauthn/server` challenge persistence in `MfaChallenge` with `userVerification: 'required'`.
   - **Super Admin Prioritization:** `SUPER_ADMIN` accounts are blocked (`403 MFA_ENROLLMENT_REQUIRED`) from accessing sensitive management routes (`/api/admin/users`, `/api/admin/settings`, `/api/admin/audit-logs`, `/api/admin/consents`, `/api/admin/retention`, full PII reveal/erasure) until MFA is enrolled, and cannot disable MFA.
   - **Recovery Codes & Reauthentication:** Enrolling MFA issues 8 cryptographically random `XXXX-XXXX` recovery codes stored solely as domain-separated HMAC-SHA256 digests (`MfaRecoveryCode`). Configuring/rotating/disabling MFA or passkeys requires explicit reauthentication (`currentPassword` + active TOTP code). Challenge brute-forcing burns after 5 failed attempts.

4. **Shared Distributed Rate Limiting & Trusted Proxy IP (`src/lib/rateLimit.ts`, `src/lib/http.ts`):**
   - Supports **Redis** (`ioredis` TCP Lua atomic limiter), **Upstash Redis REST**, and **PostgreSQL / D1 `RateLimitBucket`**, with distinct limit profiles per endpoint (`adminLogin`, `adminLoginEmail`, `passwordResetRequest`, `passwordResetConfirm`, `mfaVerify`, `authPasskey`, `admissionEnquiry`, `contactEnquiry`, `hostelEnquiry`, `transportEnquiry`, `adminRead`, `adminMutation`, `adminSensitive`).
   - Fails closed (`503`) in production if shared rate-limit stores fail — never silently falls back to unlimited requests or per-process memory.
   - `getClientIp` validates IPv4/IPv6 syntax and extracts client IPs right-to-left using `TRUST_PROXY_HOPS` and optional `TRUSTED_PROXY_IPS`, preventing client `X-Forwarded-For` spoofing.

5. **Cloudflare Turnstile Fail-Closed Verification (`src/services/turnstileService.ts`):**
   - Production requires a valid `CLOUDFLARE_TURNSTILE_SECRET_KEY` and rejects missing/invalid/expired/reused/untrusted-hostname/action-mismatched tokens.
   - Network failures or missing secrets in production fail closed (`503`).
   - Bypass is strictly allowed only in non-production when `TURNSTILE_DEV_BYPASS=true` is explicitly configured; ignored and rejected in production.

6. **Student, Parent & Staff Data Protection, Encryption & DPDP Compliance (`src/services/cryptoService.ts`, `piiService.ts`, `retentionService.ts`):**
   - Sensitive fields across enquiries and transport driver phone numbers are encrypted at rest with **AES-256-GCM** (`enc:v1:...`) using domain-separated keys derived from `PII_ENCRYPTION_KEY`, paired with HMAC-SHA256 blind indexes (`emailHash`, `phoneHash`) for deduplication and lookup.
   - Bulk admin enquiry listings mask student names, parent details, emails, phone numbers, dates of birth, addresses, and notes (`isMasked: true`). Full single-record decryption (`/api/admin/enquiries?id=...&type=...`) is restricted to `ADMIN` and `SUPER_ADMIN` (with Super Admin MFA satisfied) and creates an audit record (`SENSITIVE_RECORD_ACCESS`).
   - Public forms display an explicit DPDP Privacy Notice (`Notice 2026-12-v1`), prohibit preselected checkboxes, require explicit consent acceptance (`consentAccepted`) and verifiable parent/guardian confirmation (`guardianConfirmed`) for children's enquiries, store timestamped `ConsentRecord`s with pseudonymous IP hashes, support admin-triggered permanent erasure (`DELETE /api/admin/enquiries`), and auto-expire retained enquiries (`730` days admission, `365` days contact/facility).

7. **Security Audit Logging (`src/services/auditService.ts`):**
   - Captures structured `SECURITY_AUDIT` JSON logs and persistent `AuditLog` entries with actor, action, entity, outcome (`SUCCESS`/`FAILURE`/`DENIED`/`BLOCKED`), severity (`INFO`/`WARN`/`HIGH`/`CRITICAL`), IP, and sanitized metadata — scrubbing credentials, tokens, recovery codes, and full PII.

---

## 2. Administrator Account Recovery Procedures

If an administrator loses access to credentials or an MFA device:
1. **Lost Password (MFA Available):** Use `/admin/forgot-password` to receive a single-use 20-minute `#token=` reset link, verify new password complexity, and re-authenticate with MFA. All existing sessions are revoked automatically.
2. **Lost TOTP Device (Recovery Code Available):** Choose **Recovery Code (`XXXX-XXXX`)** during sign-in MFA challenge. Immediately rotate recovery codes (`rotateRecoveryCodes`) and re-enroll your authenticator or passkey inside **Security & MFA**.
3. **Lost Both MFA Device & All Recovery Codes:** Another active `SUPER_ADMIN` signs into **Users & Audit**, enters their own password in **Super Admin Reauthentication Password**, and clicks **Reset MFA** (`PATCH /api/admin/users` `{ id, resetMfa: true, currentPassword }`). This atomically clears TOTP, passkeys, recovery codes, increments `tokenVersion`, revokes all active sessions for the locked-out user, and logs `ADMIN_MFA_RESET` (`HIGH`). The user must then log in and enroll fresh MFA before resuming privileged duties.
4. **Sole Super Admin Total Lockout (Emergency CLI Break-Glass):** Access the production database over secure host/SSH or private admin tunnel and rotate password / reset MFA directly via database administration CLI, followed by immediate re-enrollment of TOTP and Passkey MFA and review of `AuditLog`.

---

## 3. Production Security Checklist

- [ ] Set distinct >= 64-char hex random values for `SESSION_SECRET` and `PII_ENCRYPTION_KEY` (plus optional `PII_INDEX_KEY`).
- [ ] Run PostgreSQL + Redis in an isolated internal network; require TLS (`sslmode=require`) if PostgreSQL crosses untrusted networks.
- [ ] Configure `PUBLIC_SITE_URL=https://...`, `CLOUDFLARE_TURNSTILE_SECRET_KEY`, `PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`, `TRUST_PROXY=true`, `TURNSTILE_DEV_BYPASS=false`, and `ALLOW_INSECURE_LOCAL_HTTP=false`.
- [ ] Bootstrap the initial `SUPER_ADMIN` with `INITIAL_ADMIN_PASSWORD` (>= 12 chars + complexity), sign in immediately, and enroll TOTP MFA + emergency Recovery Codes (+ optional WebAuthn Passkey).
- [ ] Schedule encrypted backups (`BACKUP_ENCRYPTION_KEY="..." ./scripts/backup_db.sh`) and daily retention purges (`npm run db:purge`).
- [ ] Confirm no `.env`, certificates, `d1_seed.sql`, or `.enc`/`.sql.gz` dumps are ever tracked in Git.
