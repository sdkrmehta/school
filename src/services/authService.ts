/**
 * S.B. PUBLIC SCHOOL — Admin Authentication & Session Management
 * Secure password hashing, fail-closed HMAC sessions, DB session revocation, and RBAC.
 */

import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import * as cookie from 'cookie';
import prisma from '../db/prisma';
import { getClientIp } from '../lib/http';

export const SESSION_COOKIE_NAME = 'sb_admin_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'STAFF';

const KNOWN_INSECURE_DEV_SECRET = 'sb-school-dev-secret-key-32chars-minimum-security-token-xyz';

// Precomputed valid bcrypt hash (cost 12) for constant-time verification when user does not exist
const DUMMY_PASSWORD_HASH =
  '$2b$12$8K1p/a0dL1LXMIgoEDFrwOfMQ1L9P1z6n7Q5p2z8y9W3vX4cZ2dKe';

declare global {
  // eslint-disable-next-line no-var
  var __sbDevSessionSecret: string | undefined;
}

export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim() || '';
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!envSecret || envSecret.length < 32 || envSecret === KNOWN_INSECURE_DEV_SECRET) {
      throw new Error(
        '[AuthService] FATAL: SESSION_SECRET must be set to a random >=32 character secret in production.'
      );
    }
    return envSecret;
  }

  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }

  if (!globalThis.__sbDevSessionSecret) {
    globalThis.__sbDevSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__sbDevSessionSecret;
}

export function shouldUseSecureCookie(): boolean {
  if (process.env.NODE_ENV !== 'production') return false;
  if (process.env.ALLOW_INSECURE_LOCAL_HTTP === 'true') return false;
  const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || '';
  if (siteUrl.startsWith('http://localhost') || siteUrl.startsWith('http://127.0.0.1')) {
    return false;
  }
  return true;
}

// ── 1. Password Hashing ─────────────────────────────────────
export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(plainPassword, salt);
}

export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, hash);
}

export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  try {
    await bcrypt.compare(plainPassword, DUMMY_PASSWORD_HASH);
  } catch {
    // Timing equalization only
  }
}

// ── 2. Session Token Encoding & Decoding ────────────────────
export interface ParsedSessionToken {
  userId: string;
  email: string;
  tv: number;
  jti: string;
  expiresAt: number;
}

export function createSessionToken(
  userId: string,
  email: string,
  tokenVersion = 0,
  jti = crypto.randomUUID()
): string {
  const secret = getSessionSecret();
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = JSON.stringify({ userId, email, tv: tokenVersion, jti, expiresAt });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');

  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${signature}`;
}

export function parseSessionToken(token: string): ParsedSessionToken | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;

    if (!encoded || !/^[0-9a-f]{64}$/i.test(signature)) {
      console.warn('[AuthService] Invalid session signature format');
      return null;
    }

    const secret = getSessionSecret();
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');

    const sigBuf = Buffer.from(signature, 'hex');
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      console.warn('[AuthService] Invalid session signature');
      return null;
    }

    const json = Buffer.from(encoded, 'base64url').toString('utf8');
    const data = JSON.parse(json);

    if (
      !data ||
      typeof data.userId !== 'string' ||
      typeof data.email !== 'string' ||
      typeof data.expiresAt !== 'number' ||
      !Number.isFinite(data.expiresAt)
    ) {
      return null;
    }

    if (Date.now() > data.expiresAt) {
      console.warn('[AuthService] Session token expired');
      return null;
    }

    return {
      userId: data.userId,
      email: data.email,
      tv: typeof data.tv === 'number' ? data.tv : 0,
      jti: typeof data.jti === 'string' ? data.jti : '',
      expiresAt: data.expiresAt,
    };
  } catch {
    return null;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ── 3. Cookie Management ────────────────────────────────────
export function getSessionCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export function serializeSessionCookie(token: string): string {
  return cookie.serialize(SESSION_COOKIE_NAME, token, getSessionCookieOptions(SESSION_MAX_AGE_SECONDS));
}

export function serializeLogoutCookie(): string {
  return cookie.serialize(SESSION_COOKIE_NAME, '', getSessionCookieOptions(0));
}

export function extractSessionCookie(requestOrCookies: any): string | null {
  if (!requestOrCookies) return null;

  if (typeof requestOrCookies.get === 'function') {
    const c = requestOrCookies.get(SESSION_COOKIE_NAME);
    if (c) {
      return typeof c === 'object' && 'value' in c ? c.value : String(c);
    }
  }

  if (requestOrCookies.headers && typeof requestOrCookies.headers.get === 'function') {
    const cookieHeader = requestOrCookies.headers.get('cookie') || '';
    const parsed = cookie.parse(cookieHeader);
    return parsed[SESSION_COOKIE_NAME] || null;
  }

  if (typeof requestOrCookies === 'string') {
    const parsed = cookie.parse(requestOrCookies);
    return parsed[SESSION_COOKIE_NAME] || null;
  }

  return null;
}

// ── 4. Server-Side Session Persistence & Revocation ─────────
export async function createAdminSession(
  adminUserId: string,
  token: string,
  expiresAtMs: number,
  request?: Request | null
) {
  const tokenHash = hashSessionToken(token);
  const ipAddress = getClientIp(request);
  const userAgent = request?.headers.get('user-agent')?.slice(0, 255) || null;

  // Prune expired sessions for this user opportunistically
  await prisma.adminSession.deleteMany({
    where: {
      adminUserId,
      expiresAt: { lt: new Date() },
    },
  });

  return prisma.adminSession.create({
    data: {
      adminUserId,
      tokenHash,
      expiresAt: new Date(expiresAtMs),
      ipAddress,
      userAgent,
    },
  });
}

export async function revokeSessionToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  try {
    const tokenHash = hashSessionToken(token);
    await prisma.adminSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  } catch (err) {
    console.error('[AuthService:revokeSessionToken Error]', err);
  }
}

export async function revokeAllAdminSessions(adminUserId: string): Promise<void> {
  await prisma.adminSession.updateMany({
    where: { adminUserId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ── 5. Session Verification & RBAC ──────────────────────────
export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  lastLogin: Date | null;
}

export async function getAuthenticatedAdmin(
  requestOrCookies: any
): Promise<AuthenticatedAdmin | null> {
  const token = extractSessionCookie(requestOrCookies);
  if (!token) return null;

  const sessionData = parseSessionToken(token);
  if (!sessionData) return null;

  try {
    const tokenHash = hashSessionToken(token);
    const dbSession = await prisma.adminSession.findUnique({
      where: { tokenHash },
      include: {
        adminUser: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            isActive: true,
            tokenVersion: true,
            lastLogin: true,
          },
        },
      },
    });

    if (!dbSession || dbSession.revokedAt !== null || dbSession.expiresAt <= new Date()) {
      return null;
    }

    const user = dbSession.adminUser;
    if (
      !user ||
      !user.isActive ||
      user.id !== sessionData.userId ||
      user.email !== sessionData.email ||
      user.tokenVersion !== sessionData.tv
    ) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      lastLogin: user.lastLogin,
    };
  } catch (err) {
    console.error('[AuthService:getAuthenticatedAdmin Exception]', err);
    return null;
  }
}

export function hasRequiredRole(
  admin: Pick<AuthenticatedAdmin, 'role'> | null | undefined,
  allowedRoles: readonly AdminRole[]
): boolean {
  if (!admin) return false;
  return allowedRoles.includes(admin.role as AdminRole);
}
