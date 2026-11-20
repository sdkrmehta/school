# Security Architecture & Safeguarding Manual
## S.B. PUBLIC SCHOOL (v2.0)

**Security Rating:** Production Grade  
**Compliance Standards:** OWASP Top 10, Indian Digital Personal Data Protection (DPDP) Act, CBSE IT Guidelines  

---

## 1. Security Architecture Principles

The web platform is designed with defense-in-depth principles across all architectural tiers:

```
[ Edge Layer: Cloudflare HTTPS / DDoS / Turnstile Bot Mitigation ]
                           │
[ Network Layer: HttpOnly + SameSite=Lax Cookie Envelopes ]
                           │
[ API Layer: Strict Zod Request Validation & Type Coercion ]
                           │
[ Application Layer: Bcrypt(12) + HMAC-SHA256 Signed Sessions ]
                           │
[ Persistence Layer: Parameterized Prisma Queries (Anti-SQLi) ]
                           │
[ Audit Layer: Append-Only Immutable Security Logging ]
```

---

## 2. Authentication & Credential Storage

### A. Password Hashing (Bcryptjs)
- Passwords are never stored in plaintext.
- Passwords are salted and hashed using **bcrypt** with a cost factor of **12 salt rounds**.
- At 12 rounds, an offline brute-force attack on modern GPU rigs requires several years per password.
- Verification utilizes constant-time comparison to prevent timing side-channel attacks:
  ```ts
  export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
  ```

### B. Session Token Architecture
- Sessions use signed, high-entropy tokens containing `{ userId, email, expiresAt }`.
- Tokens are signed with an HMAC SHA-256 digest keyed by `SESSION_SECRET`:
  ```ts
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  ```
- Any tampering with the base64 payload invalidates the signature and rejects the session immediately.
- Tokens are stored strictly in **`HttpOnly`** cookies named `sb_admin_session`.
- Cookies carry `SameSite=Lax` and `Path=/`. In production, the `Secure` flag is enforced, preventing transmission over unencrypted HTTP.

---

## 3. Threat Mitigation Matrix

| Threat Category | Potential Attack Vector | Platform Mitigation |
|---|---|---|
| **SQL Injection (SQLi)** | Malformed input in admission or route forms | 100% Parameterized queries via **Prisma ORM**. Raw SQL concatenations are strictly forbidden. |
| **Cross-Site Scripting (XSS)** | Malicious scripts submitted in comments or inquiry fields | Astro and React automatically escape all text interpolations. Output is never rendered via `dangerouslySetInnerHTML`. |
| **Cross-Site Request Forgery (CSRF)** | Unauthorized state mutations triggered from external origins | Mutation endpoints (`POST /api/enquiries/*`, `PATCH /api/admin/*`) require `application/json` Content-Type and validate `SameSite=Lax` cookies. |
| **Brute Force & Credential Stuffing** | Automated login attempts on `/admin/login` | Rate limiting support, 12-round bcrypt hash computation throttling, and Cloudflare Turnstile token validation hooks. |
| **Privilege Escalation** | Unauthorized users calling administrative API routes | `getAuthenticatedAdmin(request)` validates the user's active session and status in the database before granting access to `/api/admin/*`. |
| **Data Leaks / Privacy Violations** | Inadvertent exposure of minor student records | Student enquiries do not require mandatory government IDs or Aadhaar numbers online; documents are verified physically on campus. |

---

## 4. Audit Logging & Non-Repudiation

All state-altering actions performed in the Administration Dashboard are logged to the `AuditLog` table:

```ts
await logAudit({
  adminUserId: user.id,
  action: 'UPDATE',
  entity: 'ENQUIRY',
  entityId: enquiryId,
  details: `Updated status to ${status}`,
  ipAddress: clientIp,
  userAgent: request.headers.get('user-agent'),
});
```

The audit log records:
1. Acting administrator ID
2. Action type (`LOGIN`, `LOGOUT`, `CREATE`, `UPDATE`, `DELETE`)
3. Target entity and ID
4. IP address of the request
5. HTTP User-Agent header
6. Timestamp (UTC)

---

## 5. Security Checklist for Production Deployment

Before launching to a public domain:
- [ ] Generate a random 64-character string for `SESSION_SECRET` (e.g. `openssl rand -hex 32`).
- [ ] Change the default `admin@sbpublicschool.in` password.
- [ ] Ensure `NODE_ENV=production` is set so the `Secure` cookie flag is active.
- [ ] Configure HTTPS / SSL certificates (Let's Encrypt / Cloudflare).
- [ ] Enable Cloudflare Turnstile keys in `.env` to prevent automated form spam.
- [ ] Set up daily automated backups for the PostgreSQL database.
