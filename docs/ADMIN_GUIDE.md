# School Administration & Staff User Manual
## S.B. PUBLIC SCHOOL — Portal Operations Guide

---

## 1. Signing In, Passkeys & Multi-Factor Authentication

1. Navigate to `/admin/login`.
2. Enter your administrator email and password (`Sign In with Passkey` is also available once a WebAuthn passkey is registered).
3. If MFA is active on your account, enter the 6-digit authenticator code (or a single-use `XXXX-XXXX` recovery code) on the MFA challenge step.
4. **Super Admin Mandatory MFA:** `SUPER_ADMIN` accounts must enroll an authenticator app (TOTP) or WebAuthn passkey in **Security & MFA** immediately upon first login before User Management, School Settings, Security Audit Logs, Retention Purge, or unmasked full enquiry records become accessible.

## 2. Managing Security, MFA & Passkeys (**Security & MFA** Tab)

- **Change Password:** Requires current password + new password (`>= 12` characters, uppercase, lowercase, digit, symbol). Changing your password immediately revokes all active sessions across all devices.
- **TOTP Setup & Recovery Codes:** Confirm your current password to generate a Base32 authenticator secret, verify a 6-digit code, and store the 8 generated recovery codes offline in a secure password manager (shown once).
- **Rotate Recovery Codes:** Reauthenticate with current password + TOTP code to invalidate old recovery codes and issue fresh ones.
- **Passkeys:** Register hardware keys or platform biometrics (Windows Hello / Touch ID) after password reauthentication.
- **Forgot Password:** Use `/admin/forgot-password` to request a single-use 20-minute `#token=` reset link.

## 3. Privacy, Masking & Data Erasure in Enquiries

- Bulk list views (**Admissions**, **Messages**, **Hostel & Transport**) display **masked** student and parent fields (`A*** S***`, masked email/phone, masked DOB) alongside status and triage controls.
- `ADMIN` and `SUPER_ADMIN` accounts (with verified MFA) may click **View / Edit** to inspect full decrypted enquiry details — every unmasked record access is logged in `AuditLog`. `STAFF` accounts see masked summaries and can update triage statuses/notes without full PII access.
- To honor a parent/guardian **Right to Erasure** request under DPDP rules, open the record (`ADMIN` or `SUPER_ADMIN`) and click **Erase Personal Data** -> **Confirm Permanent Erasure** (`DELETE /api/admin/enquiries`).

## 4. Managing Bus Routes, News, Disclosures & Settings

- `ADMIN` and `SUPER_ADMIN` manage Bus Routes (staff driver phones are encrypted at rest and masked from `STAFF`), News/Notices, Mandatory Public Disclosures (verify uploaded PDFs and set `isPublished` intentionally), and School Settings.
- Use **Refresh Session** in the portal header to rotate your session token cleanly without losing form work, and always click **Sign Out** when finished on shared terminals.

## 5. Super Admin User Provisioning, Audit Logs & Account Recovery

- Under **Users & Audit** (`SUPER_ADMIN` only), monitor each staff member's MFA status, provision accounts with strong initial passwords, deactivate departing accounts (revoking sessions immediately), trigger **Purge Expired Records Now**, and inspect `AuditLog` outcome/severity columns.
- **MFA Reset (Account Recovery):** If a colleague loses both their authenticator device and recovery codes, enter your password in the **Super Admin Reauthentication Password** box and click **Reset MFA** next to their account to clear their old factors, revoke active sessions, and let them re-enroll.
