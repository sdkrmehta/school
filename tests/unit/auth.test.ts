import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  hashPasswordPbkdf2,
  needsPasswordRehash,
  verifyPassword,
  createSessionToken,
  parseSessionToken,
  createCsrfToken,
  verifyCsrfToken,
  verifyCsrfTokenPair,
  shouldUseSecureCookie,
  serializeSessionCookie,
  serializeLogoutCookie,
  SESSION_COOKIE_NAME,
} from '../../src/services/authService';

describe('Auth Service Unit Tests', () => {
  describe('Password Hashing, Verification & Progressive Rehashing', () => {
    it('hashes passwords with Argon2id in Node and verifies valid plain text', async () => {
      const password = 'SecretSchoolPassword#2026!';
      const hash = await hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash.startsWith('$argon2id$')).toBe(true);
      expect(hash).not.toBe(password);
      expect(await needsPasswordRehash(hash)).toBe(false);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    it('verifies legacy PBKDF2-SHA256 hashes and flags them for Argon2id rehash in Node', async () => {
      const password = 'LegacyPassword#2025!';
      const legacyHash = await hashPasswordPbkdf2(password);

      expect(legacyHash.startsWith('$pbkdf2-sha256$100000$')).toBe(true);
      expect(await verifyPassword(password, legacyHash)).toBe(true);
      expect(await needsPasswordRehash(legacyHash)).toBe(true);
    });

    it('rejects incorrect passwords against both Argon2id and PBKDF2 hashes', async () => {
      const password = 'CorrectPassword#2026!';
      const argonHash = await hashPassword(password);
      const pbkdf2Hash = await hashPasswordPbkdf2(password);

      expect(await verifyPassword('WrongPassword#2026!', argonHash)).toBe(false);
      expect(await verifyPassword('WrongPassword#2026!', pbkdf2Hash)).toBe(false);
    });
  });

  describe('Session & CSRF Token Generation & Verification', () => {
    it('generates a signed session token that parses correctly', () => {
      const userId = 'user-test-123';
      const email = 'admin@sbpublicschool.in';

      const token = createSessionToken(userId, email);
      expect(token).toBeDefined();
      expect(token.includes('.')).toBe(true);

      const session = parseSessionToken(token);
      expect(session).not.toBeNull();
      expect(session?.userId).toBe(userId);
      expect(session?.email).toBe(email);
    });

    it('rejects tampered session tokens', () => {
      const token = createSessionToken('user-1', 'admin@sbpublicschool.in');
      const [encoded] = token.split('.');
      const tamperedSig = `${encoded}.invalidhmacsignature999`;

      const parsed = parseSessionToken(tamperedSig);
      expect(parsed).toBeNull();
    });

    it('validates user-bound double-submit CSRF tokens and blocks mismatches', () => {
      const token = createCsrfToken('uid:admin-1');
      expect(verifyCsrfToken(token, 'uid:admin-1')).toBe(true);
      expect(verifyCsrfToken(token, 'uid:admin-2')).toBe(false);
      expect(verifyCsrfToken(token, 'anon')).toBe(false);
      expect(verifyCsrfTokenPair(token, token, 'uid:admin-1')).toBe(true);
      expect(verifyCsrfTokenPair(token, `${token}x`, 'uid:admin-1')).toBe(false);
    });
  });

  describe('Cookie Serialization & Production Secure Enforcement', () => {
    it('serializes HttpOnly session cookies', () => {
      const dummyToken = 'abc.123';
      const serialized = serializeSessionCookie(dummyToken);

      expect(serialized).toContain(`${SESSION_COOKIE_NAME}=${dummyToken}`);
      expect(serialized).toContain('HttpOnly');
      expect(serialized).toContain('Path=/');
    });

    it('always enforces Secure cookies in production even if ALLOW_INSECURE_LOCAL_HTTP is set', () => {
      const prevEnv = process.env.NODE_ENV;
      const prevAllow = process.env.ALLOW_INSECURE_LOCAL_HTTP;
      try {
        process.env.NODE_ENV = 'production';
        process.env.ALLOW_INSECURE_LOCAL_HTTP = 'true';
        expect(shouldUseSecureCookie()).toBe(true);
      } finally {
        process.env.NODE_ENV = prevEnv;
        process.env.ALLOW_INSECURE_LOCAL_HTTP = prevAllow;
      }
    });

    it('serializes logout cookie with maxAge=0 to clear session', () => {
      const logoutCookie = serializeLogoutCookie();

      expect(logoutCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
      expect(logoutCookie).toContain('Max-Age=0');
    });
  });
});
