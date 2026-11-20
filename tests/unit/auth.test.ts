import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  parseSessionToken,
  serializeSessionCookie,
  serializeLogoutCookie,
  SESSION_COOKIE_NAME,
} from '../../src/services/authService';

describe('Auth Service Unit Tests', () => {
  describe('Password Hashing & Verification', () => {
    it('hashes passwords and correctly verifies valid matching plain text', async () => {
      const password = 'SecretSchoolPassword2025!';
      const hash = await hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash.length).toBeGreaterThan(20);
      expect(hash).not.toBe(password);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    it('rejects incorrect passwords against the hash', async () => {
      const password = 'CorrectPassword';
      const hash = await hashPassword(password);

      const isValid = await verifyPassword('WrongPassword', hash);
      expect(isValid).toBe(false);
    });
  });

  describe('Session Token Generation & Verification', () => {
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
  });

  describe('Cookie Serialization', () => {
    it('serializes HttpOnly session cookies', () => {
      const dummyToken = 'abc.123';
      const serialized = serializeSessionCookie(dummyToken);

      expect(serialized).toContain(`${SESSION_COOKIE_NAME}=${dummyToken}`);
      expect(serialized).toContain('HttpOnly');
      expect(serialized).toContain('Path=/');
    });

    it('serializes logout cookie with maxAge=0 to clear session', () => {
      const logoutCookie = serializeLogoutCookie();

      expect(logoutCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
      expect(logoutCookie).toContain('Max-Age=0');
    });
  });
});
