/**
 * S.B. PUBLIC SCHOOL — Admin Authentication & Session Management
 * Secure password hashing, HttpOnly session cookies, and RBAC authorization.
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import * as cookie from 'cookie';
import prisma from '../db/prisma';

export const SESSION_COOKIE_NAME = 'sb_admin_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

// ── 1. Password Hashing ─────────────────────────────────────
export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(plainPassword, salt);
}

export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, hash);
}

// ── 2. Session Token Encoding & Decoding ────────────────────
export function createSessionToken(userId: string, email: string): string {
  const secret = process.env.SESSION_SECRET || 'sb-school-dev-secret-key-32chars-minimum-security-token-xyz';
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = JSON.stringify({ userId, email, expiresAt });
  const encoded = Buffer.from(payload).toString('base64');
  
  // HMAC signature for integrity
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${signature}`;
}

export function parseSessionToken(token: string): { userId: string; email: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;

    const secret = process.env.SESSION_SECRET || 'sb-school-dev-secret-key-32chars-minimum-security-token-xyz';
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');

    if (signature !== expectedSig) {
      console.warn('[AuthService] Invalid session signature');
      return null;
    }

    const json = Buffer.from(encoded, 'base64').toString('utf8');
    const data = JSON.parse(json);

    if (Date.now() > data.expiresAt) {
      console.warn('[AuthService] Session token expired');
      return null;
    }

    return { userId: data.userId, email: data.email };
  } catch (err) {
    return null;
  }
}

// ── 3. Cookie Management ────────────────────────────────────
export function serializeSessionCookie(token: string): string {
  // Allow HTTP in dev/local environments; only enforce secure flag when explicitly in HTTPS production
  const isProdHttps = process.env.NODE_ENV === 'production' && process.env.PUBLIC_SITE_URL?.startsWith('https');
  return cookie.serialize(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: Boolean(isProdHttps),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function serializeLogoutCookie(): string {
  return cookie.serialize(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    path: '/',
    maxAge: 0,
  });
}

export function extractSessionCookie(requestOrCookies: any): string | null {
  if (!requestOrCookies) return null;

  // Case 1: Astro.cookies object (has .get() method returning { value: string } or string)
  if (typeof requestOrCookies.get === 'function') {
    const c = requestOrCookies.get(SESSION_COOKIE_NAME);
    if (c) {
      return typeof c === 'object' && 'value' in c ? c.value : String(c);
    }
  }

  // Case 2: Fetch API Request object (has headers.get('cookie'))
  if (requestOrCookies.headers && typeof requestOrCookies.headers.get === 'function') {
    const cookieHeader = requestOrCookies.headers.get('cookie') || '';
    const parsed = cookie.parse(cookieHeader);
    return parsed[SESSION_COOKIE_NAME] || null;
  }

  // Case 3: Raw cookie header string
  if (typeof requestOrCookies === 'string') {
    const parsed = cookie.parse(requestOrCookies);
    return parsed[SESSION_COOKIE_NAME] || null;
  }

  return null;
}

// ── 4. Session Verification ─────────────────────────────────
export async function getAuthenticatedAdmin(requestOrCookies: any) {
  const token = extractSessionCookie(requestOrCookies);
  if (!token) return null;

  const sessionData = parseSessionToken(token);
  if (!sessionData) return null;

  try {
    const user = await prisma.adminUser.findUnique({
      where: { id: sessionData.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        lastLogin: true,
      },
    });

    if (!user || !user.isActive) {
      return null;
    }

    return user;
  } catch (err) {
    console.error('[AuthService:getAuthenticatedAdmin Exception]', err);
    return null;
  }
}
