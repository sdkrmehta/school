import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  computeBlindIndex,
  decryptString,
  ENCRYPTED_PREFIX,
  encryptString,
  timingSafeEqualStrings,
} from '../../src/services/cryptoService';
import {
  formatAdmissionRecord,
  maskDateOfBirth,
  maskEmail,
  maskName,
  maskPhone,
} from '../../src/services/piiService';
import {
  generatePlainRecoveryCodes,
  generateTotpCodeForTesting,
  generateTotpSecretBase32,
  verifyTotpCode,
} from '../../src/services/mfaService';
import { verifyTurnstileToken } from '../../src/services/turnstileService';
import { validateProductionConfig } from '../../src/lib/configValidation';
import {
  checkProfileRateLimit,
  clearAllRateLimits,
  RATE_LIMIT_PROFILES,
} from '../../src/lib/rateLimit';
import { getClientIp, parseJsonRequest } from '../../src/lib/http';

describe('Security Services Comprehensive Unit Tests', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    await clearAllRateLimits();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  describe('PII Encryption, Blind Indexing & Masking', () => {
    it('encrypts with unique IVs, decrypts cleanly, and preserves legacy plaintext compatibility', async () => {
      const plain = 'Aarav Sharma';
      const enc1 = await encryptString(plain);
      const enc2 = await encryptString(plain);

      expect(enc1.startsWith(ENCRYPTED_PREFIX)).toBe(true);
      expect(enc2.startsWith(ENCRYPTED_PREFIX)).toBe(true);
      expect(enc1).not.toBe(enc2);
      expect(await decryptString(enc1)).toBe(plain);
      expect(await decryptString(enc2)).toBe(plain);

      // Legacy plaintext reads safely without breaking existing DB rows
      expect(await decryptString('Legacy Student')).toBe('Legacy Student');

      // Tampering ciphertext fails authentication tag verification
      const tampered = `${enc1.slice(0, -4)}AAAA`;
      await expect(decryptString(tampered)).rejects.toThrow();
    });

    it('normalizes blind indexes consistently for email & phone deduplication', async () => {
      const h1 = await computeBlindIndex(' +91 9876543210 ', 'phone');
      const h2 = await computeBlindIndex('9876543210', 'phone');
      expect(h1).toBeTruthy();
      expect(h1).toBe(h2);

      const e1 = await computeBlindIndex(' Parent@Example.COM ', 'email');
      const e2 = await computeBlindIndex('parent@example.com', 'email');
      expect(e1).toBe(e2);
    });

    it('masks student & parent PII cleanly for bulk list responses', async () => {
      expect(maskName('Aarav Kumar')).toBe('A**** K****');
      expect(maskEmail('parent@example.com')).toBe('pa***@example.com');
      expect(maskPhone('+919876543210')).toBe('********3210');
      expect(maskDateOfBirth('2016-04-12')).toBe('2016-**-**');

      const masked = await formatAdmissionRecord(
        {
          id: '1',
          studentName: await encryptString('Aarav Sharma'),
          dateOfBirth: await encryptString('2016-05-14'),
          parentName: await encryptString('Ramesh Sharma'),
          email: await encryptString('ramesh@example.com'),
          phone: await encryptString('9876543210'),
          address: await encryptString('Arki Sector 2'),
          comments: await encryptString('Interested in Grade IV'),
          notes: await encryptString('Called back'),
        },
        'masked'
      );

      expect(masked.studentName).toBe('A**** S*****');
      expect(masked.dateOfBirth).toBe('2016-**-**');
      expect(masked.email).toBe('ra***@example.com');
      expect(masked.phone).toBe('******3210');
      expect(masked.address).toContain('[Protected');
      expect(masked.isMasked).toBe(true);
    });
  });

  describe('TOTP MFA, Recovery Codes & Constant-Time Equality', () => {
    it('verifies RFC 6238 TOTP codes, enforces replay protection, and generates CSPRNG recovery codes', async () => {
      const secret = generateTotpSecretBase32();
      const now = 1_760_000_000_000;
      const code = await generateTotpCodeForTesting(secret, now);
      expect(code).toMatch(/^\d{6}$/);

      const first = await verifyTotpCode(secret, code, null, now);
      expect(first.valid).toBe(true);
      expect(first.matchedStep).toBeTypeOf('number');

      // Replaying the same TOTP step must fail
      const replay = await verifyTotpCode(secret, code, first.matchedStep!, now);
      expect(replay.valid).toBe(false);

      // Recovery codes match XXXX-XXXX format and contain no duplicates
      const codes = generatePlainRecoveryCodes(8);
      expect(codes).toHaveLength(8);
      expect(new Set(codes).size).toBe(8);
      for (const c of codes) {
        expect(c).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      }

      expect(timingSafeEqualStrings('alpha', 'alpha')).toBe(true);
      expect(timingSafeEqualStrings('alpha', 'beta')).toBe(false);
    });
  });

  describe('Cloudflare Turnstile Verification Fail-Closed Scenarios', () => {
    it('fails closed in production when secret missing, placeholder, or TURNSTILE_DEV_BYPASS=true', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
      process.env.TURNSTILE_DEV_BYPASS = 'true';

      const bypassBlocked = await verifyTurnstileToken('token-abc', '203.0.113.10');
      expect(bypassBlocked.success).toBe(false);
      expect(bypassBlocked.status).toBe(503);

      delete process.env.TURNSTILE_DEV_BYPASS;
      const missingSecret = await verifyTurnstileToken('token-abc', '203.0.113.10');
      expect(missingSecret.success).toBe(false);
      expect(missingSecret.code).toBe('TURNSTILE_UNCONFIGURED');

      process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = 'placeholder-secret-value';
      const placeholderSecret = await verifyTurnstileToken('token-abc', '203.0.113.10');
      expect(placeholderSecret.success).toBe(false);
      expect(placeholderSecret.code).toBe('TURNSTILE_UNCONFIGURED');
    });

    it('allows explicit TURNSTILE_DEV_BYPASS only in non-production', async () => {
      process.env.NODE_ENV = 'test';
      delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
      process.env.TURNSTILE_DEV_BYPASS = 'false';

      const closed = await verifyTurnstileToken('', '127.0.0.1');
      expect(closed.success).toBe(false);

      process.env.TURNSTILE_DEV_BYPASS = 'true';
      const openDev = await verifyTurnstileToken('', '127.0.0.1');
      expect(openDev.success).toBe(true);
    });

    it('validates upstream Cloudflare responses: valid, expired, action mismatch, hostname mismatch, replay, network failure', async () => {
      process.env.NODE_ENV = 'production';
      process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = 'real-secret-key-for-mock-test-12345';
      process.env.PUBLIC_SITE_URL = 'https://sbpssindri.com';
      delete process.env.TURNSTILE_DEV_BYPASS;

      // 1. Valid response with matching action & hostname
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          action: 'admission_enquiry',
          hostname: 'sbpssindri.com',
        }),
      }) as any;

      const ok = await verifyTurnstileToken('valid-token-unique-1', '203.0.113.5', {
        expectedAction: 'admission_enquiry',
      });
      expect(ok.success).toBe(true);

      // 2. Same token replayed must be rejected immediately
      const replayed = await verifyTurnstileToken('valid-token-unique-1', '203.0.113.5', {
        expectedAction: 'admission_enquiry',
      });
      expect(replayed.success).toBe(false);
      expect(replayed.code).toBe('TURNSTILE_EXPIRED_OR_REUSED');

      // 3. Action mismatch rejected
      const actionMismatch = await verifyTurnstileToken('valid-token-unique-2', '203.0.113.5', {
        expectedAction: 'contact_enquiry',
      });
      expect(actionMismatch.success).toBe(false);
      expect(actionMismatch.code).toBe('TURNSTILE_ACTION_MISMATCH');

      // 4. Untrusted hostname rejected
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          action: 'admission_enquiry',
          hostname: 'phishing-site.example',
        }),
      }) as any;
      const hostMismatch = await verifyTurnstileToken('valid-token-unique-3', '203.0.113.5', {
        expectedAction: 'admission_enquiry',
      });
      expect(hostMismatch.success).toBe(false);
      expect(hostMismatch.code).toBe('TURNSTILE_HOSTNAME_MISMATCH');

      // 5. Upstream timeout-or-duplicate error code
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: false,
          'error-codes': ['timeout-or-duplicate'],
        }),
      }) as any;
      const expired = await verifyTurnstileToken('valid-token-unique-4', '203.0.113.5');
      expect(expired.success).toBe(false);
      expect(expired.code).toBe('TURNSTILE_EXPIRED_OR_REUSED');

      // 6. Network failure fails closed (503)
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNRESET')) as any;
      const netFail = await verifyTurnstileToken('valid-token-unique-5', '203.0.113.5');
      expect(netFail.success).toBe(false);
      expect(netFail.status).toBe(503);
    });
  });

  describe('Trusted Proxy IP, Streaming Body Cap & Distributed Rate Limiting', () => {
    it('extracts X-Forwarded-For from the right to defeat leftmost header spoofing', () => {
      process.env.TRUST_PROXY = 'true';
      process.env.TRUST_PROXY_HOPS = '1';
      process.env.TRUSTED_PROXY_IPS = '10.0.0.2';

      const spoofedReq = new Request('https://sbpssindri.com/api/auth/login', {
        headers: {
          'x-forwarded-for': '1.2.3.4, 198.51.100.77',
        },
      });

      // Untrusted socket peer cannot spoof XFF
      expect(getClientIp(spoofedReq, '127.0.0.1', '192.0.2.99')).toBe('192.0.2.99');

      // Trusted reverse proxy appends actual client IP at right edge
      expect(getClientIp(spoofedReq, '127.0.0.1', '10.0.0.2')).toBe('198.51.100.77');

      // Rejects invalid injected XFF values
      const badIpReq = new Request('https://sbpssindri.com/', {
        headers: { 'x-forwarded-for': '999.999.999.999, not an ip' },
      });
      expect(getClientIp(badIpReq, '127.0.0.1', '10.0.0.2')).toBe('10.0.0.2');
    });

    it('aborts oversized chunked request streams without Content-Length', async () => {
      const bigStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`{"msg":"${'a'.repeat(5000)}"}`));
          controller.close();
        },
      });
      const req = new Request('http://localhost/api/enquiries/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: bigStream,
        // @ts-expect-error Node fetch duplex hint
        duplex: 'half',
      });

      const res = await parseJsonRequest(req, 1024);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.response.status).toBe(413);
      }
    });

    it('isolates endpoint buckets and fails closed in production if Redis backend errors', async () => {
      process.env.RATE_LIMIT_BACKEND = 'memory';
      for (let i = 0; i < RATE_LIMIT_PROFILES.admissionEnquiry.limit; i++) {
        const res = await checkProfileRateLimit(RATE_LIMIT_PROFILES.admissionEnquiry, '203.0.113.1');
        expect(res.allowed).toBe(true);
      }
      const blockedAdmission = await checkProfileRateLimit(
        RATE_LIMIT_PROFILES.admissionEnquiry,
        '203.0.113.1'
      );
      expect(blockedAdmission.allowed).toBe(false);
      expect(blockedAdmission.retryAfterSeconds).toBeGreaterThan(0);

      // Separate profile bucket (contactEnquiry) remains unaffected
      const contactAllowed = await checkProfileRateLimit(
        RATE_LIMIT_PROFILES.contactEnquiry,
        '203.0.113.1'
      );
      expect(contactAllowed.allowed).toBe(true);

      // Fail-closed in production when remote Redis REST fails and DB fallback disabled
      process.env.NODE_ENV = 'production';
      process.env.RATE_LIMIT_BACKEND = 'redis-rest';
      process.env.RATE_LIMIT_DB_FALLBACK = 'false';
      process.env.UPSTASH_REDIS_REST_URL = 'https://redis.invalid';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network down')) as any;

      const prodFail = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminLogin, '203.0.113.1');
      expect(prodFail.allowed).toBe(false);
      expect(prodFail.unavailable).toBe(true);
    });
  });

  describe('Production Configuration Validation', () => {
    it('flags insecure secrets, dev bypass flags, HTTP site URLs, and missing rate limiter in production', () => {
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = 'short';
      process.env.PII_ENCRYPTION_KEY = 'placeholder-key-that-fails';
      process.env.ALLOW_INSECURE_LOCAL_HTTP = 'true';
      process.env.TURNSTILE_DEV_BYPASS = 'true';
      process.env.SEED_DEMO_DATA = 'true';
      process.env.PUBLIC_SITE_URL = 'http://localhost:4321';
      process.env.DATABASE_URL = 'file:./dev.db';
      delete process.env.REDIS_URL;
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.RATE_LIMIT_BACKEND;

      const invalid = validateProductionConfig();
      expect(invalid.ok).toBe(false);
      expect(invalid.errors.length).toBeGreaterThanOrEqual(7);

      // Now configure valid hardened production configuration
      process.env.SESSION_SECRET = 'prod-session-secret-0123456789abcdef0123456789abcdef';
      process.env.PII_ENCRYPTION_KEY = 'prod-pii-encrypt-fedcba9876543210fedcba9876543210';
      process.env.ALLOW_INSECURE_LOCAL_HTTP = 'false';
      process.env.TURNSTILE_DEV_BYPASS = 'false';
      process.env.SEED_DEMO_DATA = 'false';
      process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = '0x4AAAAAArealTurnstileSecretValue';
      process.env.PUBLIC_SITE_URL = 'https://sbpssindri.com';
      process.env.DATABASE_URL = 'postgresql://user:pass@pg.internal:5432/school?sslmode=require';
      process.env.REDIS_URL = 'redis://redis:6379';

      const valid = validateProductionConfig();
      expect(valid.ok).toBe(true);
      expect(valid.errors).toEqual([]);
    });
  });
});
