/**
 * S.B. PUBLIC SCHOOL — Admin Authentication, Session, CSRF & Password Security
 *
 * Dual-runtime design:
 * - Node.js 24 LTS: Argon2id password hashing + transparent rehashing of legacy PBKDF2/bcrypt accounts.
 * - Cloudflare Workers: WebCrypto PBKDF2-SHA256 (100,000 iterations) + bcrypt verification.
 * - Both runtimes: fail-closed HMAC-SHA256 signed tokens, DB session revocation, session rotation,
 *   double-submit user-bound CSRF tokens, and single-use password reset tokens.
 */

import nodeCrypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import * as cookie from 'cookie';
import prisma from '../db/prisma';
import { getClientIp } from '../lib/http';
import { isWeakSecretValue } from '../lib/configValidation';
import { getEnvVar, isProductionRuntime, isWorkersRuntime } from '../lib/runtimeEnv';
import { sha256Hex, timingSafeEqualStrings } from './cryptoService';

export const SESSION_COOKIE_NAME = 'sb_admin_session';
export const CSRF_COOKIE_NAME = 'sb_csrf_token';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours absolute session lifetime
export const SESSION_IDLE_TIMEOUT_SECONDS = 60 * 60 * 4; // 4 hours idle timeout
export const CSRF_MAX_AGE_SECONDS = 60 * 60 * 12;
export const PASSWORD_RESET_TTL_MS = 20 * 60 * 1000; // 20 minutes

const PBKDF2_ITERATIONS = 100_000; // Cloudflare Workers WebCrypto maximum
const ARGON2_MEMORY_COST = 65_536; // 64 MiB
const ARGON2_TIME_COST = 3;
const ARGON2_PARALLELISM = 1;

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'STAFF';
export type AuthLevel = 'PASSWORD' | 'MFA' | 'PASSKEY';

const DUMMY_PBKDF2_HASH =
  '$pbkdf2-sha256$100000$MDEyMzQ1Njc4OWFiY2RlZg$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

declare global {
  // eslint-disable-next-line no-var
  var __sbDevSessionSecret: string | undefined;
}

export function getSessionSecret(): string {
  const envSecret = getEnvVar('SESSION_SECRET')?.trim() || '';
  const isProd = isProductionRuntime();

  if (isProd) {
    if (!envSecret || isWeakSecretValue(envSecret)) {
      throw new Error(
        '[AuthService] FATAL: SESSION_SECRET must be set to a random >=32 character non-placeholder secret in production.'
      );
    }
    return envSecret;
  }

  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }

  if (!globalThis.__sbDevSessionSecret) {
    globalThis.__sbDevSessionSecret = nodeCrypto.randomBytes(32).toString('hex');
  }
  return globalThis.__sbDevSessionSecret;
}

export function shouldUseSecureCookie(): boolean {
  // Never permit downgrade to insecure cookies in production
  if (isProductionRuntime()) {
    return true;
  }
  if (getEnvVar('ALLOW_INSECURE_LOCAL_HTTP') === 'true') {
    return false;
  }
  const siteUrl = getEnvVar('PUBLIC_SITE_URL')?.trim() || '';
  if (siteUrl.startsWith('https://')) {
    return true;
  }
  return false;
}

// ── 1. Password Hashing (Argon2id in Node, PBKDF2 in Workers, Bcrypt legacy) ──

function encodeBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function decodeBase64Url(str: string): Uint8Array {
  return new Uint8Array(Buffer.from(str, 'base64url'));
}

interface Argon2ModuleLike {
  IS_NODE_STUB?: boolean;
  argon2id: 0 | 1 | 2;
  hash(password: string, options: Record<string, unknown>): Promise<string>;
  verify(digest: string, password: string): Promise<boolean>;
  needsRehash(digest: string, options: Record<string, unknown>): boolean;
}

async function loadArgon2(): Promise<Argon2ModuleLike | null> {
  if (isWorkersRuntime()) return null;
  try {
    const mod = (await import('argon2')) as unknown as Argon2ModuleLike;
    if (mod?.IS_NODE_STUB) return null;
    if (typeof mod?.hash === 'function' && typeof mod?.verify === 'function') {
      return mod;
    }
    return null;
  } catch {
    return null;
  }
}

async function derivePbkdf2Bits(
  plainPassword: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(plainPassword),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBuffer = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      iterations,
    },
    keyMaterial,
    256
  );
  return new Uint8Array(derivedBuffer);
}

export async function hashPasswordPbkdf2(plainPassword: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Bits(plainPassword, salt, PBKDF2_ITERATIONS);
  return `$pbkdf2-sha256$${PBKDF2_ITERATIONS}$${encodeBase64Url(salt)}$${encodeBase64Url(derived)}`;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const argon2 = await loadArgon2();
  if (argon2) {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: ARGON2_MEMORY_COST,
      timeCost: ARGON2_TIME_COST,
      parallelism: ARGON2_PARALLELISM,
    });
  }
  return hashPasswordPbkdf2(plainPassword);
}

export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  if (!hash || typeof hash !== 'string') return false;

  if (hash.startsWith('$argon2')) {
    const argon2 = await loadArgon2();
    if (!argon2) {
      console.error('[AuthService] Argon2 hash encountered in runtime without Argon2 support.');
      return false;
    }
    try {
      return await argon2.verify(hash, plainPassword);
    } catch {
      return false;
    }
  }

  if (hash.startsWith('$pbkdf2-sha256$')) {
    try {
      const parts = hash.split('$');
      if (parts.length !== 5) return false;
      const iterations = Number(parts[2]);
      const maxAllowed = isWorkersRuntime() ? PBKDF2_ITERATIONS : 600_000;
      if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > maxAllowed) {
        return false;
      }
      const salt = decodeBase64Url(parts[3]);
      const expected = decodeBase64Url(parts[4]);
      if (salt.length < 8 || expected.length !== 32) return false;

      const actual = await derivePbkdf2Bits(plainPassword, salt, iterations);
      if (actual.length !== expected.length) return false;
      return nodeCrypto.timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
    return bcrypt.compare(plainPassword, hash);
  }

  return false;
}

export async function needsPasswordRehash(hash: string): Promise<boolean> {
  if (!hash || typeof hash !== 'string') return false;
  const argon2 = await loadArgon2();
  if (!argon2) {
    // Workers runtime supports PBKDF2-100k natively; rehash legacy bcrypt hashes if seen
    return hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$');
  }

  if (!hash.startsWith('$argon2id$')) {
    return true;
  }

  try {
    return argon2.needsRehash(hash, {
      type: argon2.argon2id,
      memoryCost: ARGON2_MEMORY_COST,
      timeCost: ARGON2_TIME_COST,
      parallelism: ARGON2_PARALLELISM,
    });
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  try {
    await verifyPassword(plainPassword, DUMMY_PBKDF2_HASH);
  } catch {
    // Timing equalization only
  }
}

// ── 2. Session Token Encoding & Decoding ──────────────────────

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
  jti = nodeCrypto.randomUUID()
): string {
  const secret = getSessionSecret();
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = JSON.stringify({ userId, email, tv: tokenVersion, jti, expiresAt });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');

  const signature = nodeCrypto.createHmac('sha256', secret).update(encoded).digest('hex');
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
    const expectedSig = nodeCrypto.createHmac('sha256', secret).update(encoded).digest('hex');

    const sigBuf = Buffer.from(signature, 'hex');
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expectedBuf.length || !nodeCrypto.timingSafeEqual(sigBuf, expectedBuf)) {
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
  return nodeCrypto.createHash('sha256').update(token).digest('hex');
}

// ── 3. Signed Double-Submit CSRF Tokens ──────────────────────

export function getCsrfSubjectForUser(adminUserId: string): string {
  return `uid:${adminUserId}`;
}

export function createCsrfToken(subject = 'anon'): string {
  const secret = getSessionSecret();
  const nonce = nodeCrypto.randomBytes(16).toString('base64url');
  const ts = Math.floor(Date.now() / 1000).toString(36);
  const subEncoded = Buffer.from(subject, 'utf8').toString('base64url');
  const body = `${nonce}.${ts}.${subEncoded}`;
  const sig = nodeCrypto
    .createHmac('sha256', secret)
    .update(`sb-csrf-v1:${body}`)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyCsrfToken(
  token: string | null | undefined,
  expectedSubject?: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [nonce, tsStr, subEncoded, sig] = parts;
  if (!nonce || !tsStr || !subEncoded || !sig) return false;

  const tsSec = Number.parseInt(tsStr, 36);
  if (!Number.isFinite(tsSec)) return false;
  const ageSec = Math.floor(Date.now() / 1000) - tsSec;
  if (ageSec < -60 || ageSec > CSRF_MAX_AGE_SECONDS) {
    return false;
  }

  try {
    const secret = getSessionSecret();
    const body = `${nonce}.${tsStr}.${subEncoded}`;
    const expectedSig = nodeCrypto
      .createHmac('sha256', secret)
      .update(`sb-csrf-v1:${body}`)
      .digest('base64url');

    if (!timingSafeEqualStrings(sig, expectedSig)) {
      return false;
    }

    const tokenSubject = Buffer.from(subEncoded, 'base64url').toString('utf8');
    if (expectedSubject && tokenSubject !== expectedSubject) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function verifyCsrfTokenPair(
  cookieToken: string | null | undefined,
  headerToken: string | null | undefined,
  expectedSubject?: string
): boolean {
  if (!cookieToken || !headerToken) return false;
  if (!timingSafeEqualStrings(cookieToken, headerToken)) return false;
  return verifyCsrfToken(cookieToken, expectedSubject);
}

export function getCsrfCookieOptions(maxAge = CSRF_MAX_AGE_SECONDS) {
  return {
    httpOnly: false, // Read by same-origin authenticated frontend to send X-CSRF-Token header
    secure: shouldUseSecureCookie(),
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export function serializeCsrfCookie(token: string, maxAge = CSRF_MAX_AGE_SECONDS): string {
  return cookie.serialize(CSRF_COOKIE_NAME, token, getCsrfCookieOptions(maxAge));
}

export function extractNamedCookie(requestOrCookies: any, name: string): string | null {
  if (!requestOrCookies) return null;

  if (typeof requestOrCookies.get === 'function') {
    const c = requestOrCookies.get(name);
    if (c) {
      return typeof c === 'object' && 'value' in c ? c.value : String(c);
    }
  }

  if (requestOrCookies.headers && typeof requestOrCookies.headers.get === 'function') {
    const cookieHeader = requestOrCookies.headers.get('cookie') || '';
    const parsed = cookie.parse(cookieHeader);
    return parsed[name] || null;
  }

  if (typeof requestOrCookies === 'string') {
    const parsed = cookie.parse(requestOrCookies);
    return parsed[name] || null;
  }

  return null;
}

export function extractCsrfCookie(requestOrCookies: any): string | null {
  return extractNamedCookie(requestOrCookies, CSRF_COOKIE_NAME);
}

// ── 4. Cookie Management ─────────────────────────────────────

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
  return cookie.serialize(
    SESSION_COOKIE_NAME,
    token,
    getSessionCookieOptions(SESSION_MAX_AGE_SECONDS)
  );
}

export function serializeLogoutCookie(): string {
  return cookie.serialize(SESSION_COOKIE_NAME, '', getSessionCookieOptions(0));
}

export function serializeLogoutCookies(): string[] {
  return [serializeLogoutCookie(), serializeCsrfCookie('', 0)];
}

export function extractSessionCookie(requestOrCookies: any): string | null {
  return extractNamedCookie(requestOrCookies, SESSION_COOKIE_NAME);
}

// ── 5. Server-Side Session Persistence, Refresh & Revocation ──

export interface CreateAdminSessionOptions {
  authLevel?: AuthLevel;
  mfaVerifiedAt?: Date | null;
}

export async function createAdminSession(
  adminUserId: string,
  token: string,
  expiresAtMs: number,
  request?: Request | null,
  options: CreateAdminSessionOptions = {}
) {
  const tokenHash = hashSessionToken(token);
  const ipAddress = getClientIp(request);
  const userAgent = request?.headers.get('user-agent')?.slice(0, 255) || null;
  const now = new Date();

  await prisma.adminSession.deleteMany({
    where: {
      adminUserId,
      OR: [{ expiresAt: { lt: now } }, { revokedAt: { not: null } }],
    },
  });

  return prisma.adminSession.create({
    data: {
      adminUserId,
      tokenHash,
      authLevel: options.authLevel ?? 'PASSWORD',
      mfaVerifiedAt: options.mfaVerifiedAt ?? null,
      lastActiveAt: now,
      expiresAt: new Date(expiresAtMs),
      ipAddress,
      userAgent,
    },
  });
}

export async function refreshAdminSession(
  currentToken: string,
  request?: Request | null
): Promise<{
  token: string;
  csrfToken: string;
  admin: AuthenticatedAdmin;
} | null> {
  const admin = await getAuthenticatedAdmin(
    request ?? ({ headers: { get: (h: string) => (h.toLowerCase() === 'cookie' ? `${SESSION_COOKIE_NAME}=${encodeURIComponent(currentToken)}` : null) } } as unknown as Request)
  );
  if (!admin) return null;

  const user = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { id: true, email: true, tokenVersion: true, isActive: true },
  });
  if (!user || !user.isActive) return null;

  const oldHash = hashSessionToken(currentToken);
  const nextToken = createSessionToken(user.id, user.email, user.tokenVersion);
  const parsed = parseSessionToken(nextToken);
  if (!parsed) return null;

  const now = new Date();
  await prisma.adminSession.updateMany({
    where: { tokenHash: oldHash, revokedAt: null },
    data: { revokedAt: now },
  });

  await createAdminSession(user.id, nextToken, parsed.expiresAt, request, {
    authLevel: admin.authLevel,
    mfaVerifiedAt: admin.mfaVerifiedAt,
  });

  const csrfToken = createCsrfToken(getCsrfSubjectForUser(user.id));
  return {
    token: nextToken,
    csrfToken,
    admin,
  };
}

export async function upgradeSessionMfaLevel(
  token: string,
  authLevel: 'MFA' | 'PASSKEY'
): Promise<void> {
  const tokenHash = hashSessionToken(token);
  await prisma.adminSession.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { authLevel, mfaVerifiedAt: new Date(), lastActiveAt: new Date() },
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
    console.error('[AuthService:revokeSessionToken Error]', err instanceof Error ? err.message : 'unknown');
  }
}

export async function revokeAllAdminSessions(adminUserId: string): Promise<void> {
  await prisma.adminSession.updateMany({
    where: { adminUserId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ── 6. Session Verification & RBAC ───────────────────────────

export interface AuthenticatedAdmin {
  id: string;
  sessionId: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  lastLogin: Date | null;
  mfaEnabled: boolean;
  authLevel: AuthLevel;
  mfaVerifiedAt: Date | null;
  mfaEnrollmentRequired: boolean;
  mfaStepUpRequired: boolean;
  hasPasskeys: boolean;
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
            mfaEnabled: true,
            lastLogin: true,
            _count: { select: { passkeys: true } },
          },
        },
      },
    });

    const now = new Date();
    if (!dbSession || dbSession.revokedAt !== null || dbSession.expiresAt <= now) {
      return null;
    }

    // Idle timeout enforcement
    const idleMs = now.getTime() - dbSession.lastActiveAt.getTime();
    if (idleMs > SESSION_IDLE_TIMEOUT_SECONDS * 1000) {
      await prisma.adminSession
        .updateMany({ where: { id: dbSession.id, revokedAt: null }, data: { revokedAt: now } })
        .catch(() => {});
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

    // Defense-in-depth: if user has MFA enabled, a plain PASSWORD session cannot authenticate
    const authLevel = (dbSession.authLevel || 'PASSWORD') as AuthLevel;
    if (user.mfaEnabled && authLevel === 'PASSWORD') {
      return null;
    }

    // Update lastActiveAt at most once per 5 minutes to avoid DB write amplification
    if (idleMs > 5 * 60 * 1000) {
      await prisma.adminSession
        .update({ where: { id: dbSession.id }, data: { lastActiveAt: now } })
        .catch(() => {});
    }

    const hasPasskeys = (user._count?.passkeys ?? 0) > 0;
    const effectiveMfaEnabled = user.mfaEnabled || hasPasskeys;

    return {
      id: user.id,
      sessionId: dbSession.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      lastLogin: user.lastLogin,
      mfaEnabled: effectiveMfaEnabled,
      authLevel,
      mfaVerifiedAt: dbSession.mfaVerifiedAt,
      mfaEnrollmentRequired: user.role === 'SUPER_ADMIN' && !effectiveMfaEnabled,
      mfaStepUpRequired: effectiveMfaEnabled && authLevel === 'PASSWORD',
      hasPasskeys,
    };
  } catch (err) {
    console.error('[AuthService:getAuthenticatedAdmin Exception]', err instanceof Error ? err.message : 'unknown');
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

export function isSuperAdminMfaSatisfied(admin: AuthenticatedAdmin | null | undefined): boolean {
  if (!admin) return false;
  if (admin.role !== 'SUPER_ADMIN') return true;
  if (!admin.mfaEnabled) return false;
  return admin.authLevel === 'MFA' || admin.authLevel === 'PASSKEY';
}

// ── 7. Password Reset Token Helpers (Expiring, Single-Use, Hashed) ──

export async function createPasswordResetToken(
  adminUserId: string,
  requestedIp: string | null
): Promise<{ rawToken: string; expiresAt: Date }> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
  const rawToken = nodeCrypto.randomBytes(32).toString('base64url');
  const tokenHash = await sha256Hex(rawToken);

  // Invalidate previous unconsumed reset tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: { adminUserId, usedAt: null },
    data: { usedAt: now },
  });

  await prisma.passwordResetToken.create({
    data: {
      adminUserId,
      tokenHash,
      expiresAt,
      requestedIp,
    },
  });

  return { rawToken, expiresAt };
}

export async function consumePasswordResetToken(
  rawToken: string
): Promise<{ adminUserId: string; email: string } | null> {
  if (!rawToken || rawToken.length < 24 || rawToken.length > 128) {
    return null;
  }

  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      adminUser: {
        select: { id: true, email: true, isActive: true },
      },
    },
  });

  if (!record || record.usedAt !== null || record.expiresAt <= now || !record.adminUser.isActive) {
    return null;
  }

  // Atomic conditional consume prevents concurrent token reuse
  const updated = await prisma.passwordResetToken.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });

  if (updated.count !== 1) {
    return null;
  }

  return {
    adminUserId: record.adminUser.id,
    email: record.adminUser.email,
  };
}
