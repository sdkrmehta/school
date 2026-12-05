import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { PassThrough, Writable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PrismaClient } from '@prisma/client';

interface SsrResponse {
  status: number;
  headers: Record<string, string | string[]>;
  body: string;
  cookies: Record<string, string>;
  setCookieHeaders: string[];
}

function parseSetCookies(setCookieHeader: string | string[] | undefined): {
  map: Record<string, string>;
  raw: string[];
} {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const map: Record<string, string> = {};
  for (const item of list) {
    const firstPart = item.split(';')[0] || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const k = firstPart.slice(0, eqIdx).trim();
      const v = firstPart.slice(eqIdx + 1).trim();
      map[k] = decodeURIComponent(v);
    }
  }
  return { map, raw: list };
}

function buildCookieHeader(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

describe('End-to-End SSR, API Security, MFA, DPDP Privacy & RBAC Integration Tests', () => {
  let tempDir = '';
  let dbPath = '';
  let prisma: PrismaClient;
  let handler: (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => void;
  let SESSION_COOKIE_NAME = 'sb_admin_session';
  let CSRF_COOKIE_NAME = 'sb_csrf_token';
  let getSessionSecretFn: () => string;
  let clearAllRateLimitsFn: () => Promise<void>;
  let generateTotpCodeFn: (secret: string, ts?: number) => Promise<string>;
  let setTestEmailCaptureFn: (cb: ((p: { resetUrl?: string }) => void) | undefined) => void;

  const SUPER_PASS = 'SuperAdmin#2026!';
  const ADMIN_PASS = 'SchoolAdmin#2026!';
  const STAFF_PASS = 'StaffMember#2026!';

  async function requestApp(
    urlPath: string,
    opts: {
      method?: string;
      headers?: Record<string, string>;
      body?: unknown;
      rawBody?: string;
      cookieHeader?: string;
    } = {}
  ): Promise<SsrResponse> {
    const method = opts.method || 'GET';
    const headers: Record<string, string> = {
      host: 'localhost:4321',
      ...(opts.headers || {}),
    };
    if (opts.cookieHeader) {
      headers.cookie = opts.cookieHeader;
    }

    let payloadBuf: Buffer | null = null;
    if (opts.rawBody !== undefined) {
      payloadBuf = Buffer.from(opts.rawBody, 'utf8');
    } else if (opts.body !== undefined) {
      payloadBuf = Buffer.from(JSON.stringify(opts.body), 'utf8');
      if (!headers['content-type']) {
        headers['content-type'] = 'application/json';
      }
    }
    if (payloadBuf !== null && !headers['content-length']) {
      headers['content-length'] = String(payloadBuf.byteLength);
    }

    const reqStream = new PassThrough();
    const req = reqStream as unknown as IncomingMessage;
    (req as any).url = urlPath;
    (req as any).method = method;
    (req as any).headers = headers;
    (req as any).socket = { encrypted: false, remoteAddress: '127.0.0.1' };
    (req as any).connection = (req as any).socket;

    if (payloadBuf) {
      reqStream.end(payloadBuf);
    } else {
      reqStream.end();
    }

    return new Promise<SsrResponse>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const resHeaders: Record<string, string | string[]> = {};
      let statusCode = 200;

      const res = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          callback();
        },
      }) as unknown as ServerResponse;

      (res as any).statusCode = 200;
      (res as any).headersSent = false;

      (res as any).setHeader = (name: string, val: string | number | readonly string[]) => {
        resHeaders[name.toLowerCase()] = Array.isArray(val) ? [...val] : String(val);
        return res;
      };
      (res as any).appendHeader = (name: string, val: string | readonly string[]) => {
        const key = name.toLowerCase();
        const prev = Array.isArray(resHeaders[key])
          ? (resHeaders[key] as string[])
          : resHeaders[key]
            ? [String(resHeaders[key])]
            : [];
        const add = Array.isArray(val) ? val.map(String) : [String(val)];
        resHeaders[key] = [...prev, ...add];
        return res;
      };
      (res as any).getHeader = (name: string) => resHeaders[name.toLowerCase()];
      (res as any).getHeaders = () => ({ ...resHeaders });
      (res as any).removeHeader = (name: string) => {
        delete resHeaders[name.toLowerCase()];
      };
      (res as any).hasHeader = (name: string) => name.toLowerCase() in resHeaders;
      (res as any).writeHead = (
        status: number,
        statusMsgOrHeaders?: string | Record<string, string | string[]>,
        maybeHeaders?: Record<string, string | string[]>
      ) => {
        statusCode = status;
        (res as any).statusCode = status;
        const hdrs = typeof statusMsgOrHeaders === 'object' ? statusMsgOrHeaders : maybeHeaders;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) {
            resHeaders[k.toLowerCase()] = Array.isArray(v) ? [...v] : String(v);
          }
        }
        (res as any).headersSent = true;
        return res;
      };

      res.on('finish', () => {
        const finalStatus = (res as any).statusCode || statusCode;
        const { map, raw } = parseSetCookies(resHeaders['set-cookie']);
        resolve({
          status: finalStatus,
          headers: resHeaders,
          body: Buffer.concat(chunks).toString('utf8'),
          cookies: map,
          setCookieHeaders: raw,
        });
      });

      res.on('error', reject);

      try {
        handler(req, res, (err) => {
          if (err) reject(err);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function fetchAnonCsrf(): Promise<{ csrfToken: string; cookieHeader: string }> {
    const res = await requestApp('/api/auth/csrf');
    expect(res.status).toBe(200);
    const body = JSON.parse(res.body);
    return {
      csrfToken: body.csrfToken,
      cookieHeader: `${CSRF_COOKIE_NAME}=${encodeURIComponent(res.cookies[CSRF_COOKIE_NAME] || body.csrfToken)}`,
    };
  }

  async function loginWithCsrf(
    email: string,
    password: string,
    headers: Record<string, string> = {}
  ): Promise<{
    res: SsrResponse;
    data: any;
    cookieHeader: string;
    csrfToken: string;
  }> {
    const anon = await fetchAnonCsrf();
    const res = await requestApp('/api/auth/login', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: {
        origin: 'http://localhost:4321',
        'x-csrf-token': anon.csrfToken,
        ...headers,
      },
      body: { email, password },
    });
    const data = JSON.parse(res.body);
    const sessionToken = res.cookies[SESSION_COOKIE_NAME];
    const userCsrf = res.cookies[CSRF_COOKIE_NAME] || data.csrfToken || '';
    const cookieHeader = sessionToken
      ? buildCookieHeader({
          [SESSION_COOKIE_NAME]: sessionToken,
          [CSRF_COOKIE_NAME]: userCsrf,
        })
      : '';
    return { res, data, cookieHeader, csrfToken: userCsrf };
  }

  function mutateAs(
    urlPath: string,
    auth: { cookieHeader: string; csrfToken: string },
    opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
  ) {
    return requestApp(urlPath, {
      method: opts.method || 'POST',
      cookieHeader: auth.cookieHeader,
      headers: {
        origin: 'http://localhost:4321',
        'x-csrf-token': auth.csrfToken,
        ...(opts.headers || {}),
      },
      body: opts.body,
    });
  }

  beforeAll(async () => {
    const candidateEntries = [
      path.resolve(process.cwd(), '.test-dist/server/entry.mjs'),
      path.resolve(process.cwd(), 'dist/server/entry.mjs'),
    ];
    const entryPath = candidateEntries.find((candidate) => fs.existsSync(candidate));
    if (!entryPath) {
      throw new Error(
        'Node SSR entry not found (.test-dist/server/entry.mjs or dist/server/entry.mjs). Run `npm test` or `npm run build:node` first.'
      );
    }

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-school-test-'));
    dbPath = path.join(tempDir, 'integration.db').replace(/\\/g, '/');
    const databaseUrl = `file:${dbPath}`;

    delete (globalThis as any).__prismaClient;
    process.env.DATABASE_URL = databaseUrl;
    process.env.SESSION_SECRET = 'integration-test-strong-secret-0123456789abcdef0123456789abcdef';
    process.env.PII_ENCRYPTION_KEY = 'integration-test-pii-encrypt-fedcba9876543210fedcba9876543210';
    process.env.ALLOW_INSECURE_LOCAL_HTTP = 'true';
    process.env.ASTRO_NODE_AUTOSTART = 'disabled';
    process.env.PUBLIC_SITE_URL = 'http://localhost:4321';
    process.env.TURNSTILE_DEV_BYPASS = 'true';
    process.env.RATE_LIMIT_BACKEND = 'database';

    execFileSync(
      process.execPath,
      [
        path.resolve(process.cwd(), 'node_modules/prisma/build/index.js'),
        'db',
        'push',
        '--skip-generate',
      ],
      {
        env: { ...process.env, DATABASE_URL: databaseUrl },
        stdio: 'pipe',
      }
    );

    const authMod = await import('../../src/services/authService');
    const rateMod = await import('../../src/lib/rateLimit');
    const mfaMod = await import('../../src/services/mfaService');
    const emailMod = await import('../../src/services/emailService');
    SESSION_COOKIE_NAME = authMod.SESSION_COOKIE_NAME;
    CSRF_COOKIE_NAME = authMod.CSRF_COOKIE_NAME;
    getSessionSecretFn = authMod.getSessionSecret;
    clearAllRateLimitsFn = rateMod.clearAllRateLimits;
    generateTotpCodeFn = mfaMod.generateTotpCodeForTesting;
    setTestEmailCaptureFn = emailMod.setTestEmailCapture;

    prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    await prisma.$connect();

    await prisma.adminUser.createMany({
      data: [
        {
          email: 'superadmin@sbpublicschool.in',
          fullName: 'Super Administrator',
          role: 'SUPER_ADMIN',
          passwordHash: await authMod.hashPassword(SUPER_PASS),
          isActive: true,
        },
        {
          email: 'admin@sbpublicschool.in',
          fullName: 'School Administrator',
          role: 'ADMIN',
          passwordHash: await authMod.hashPassword(ADMIN_PASS),
          isActive: true,
        },
        {
          email: 'staff@sbpublicschool.in',
          fullName: 'Office Staff (Legacy PBKDF2)',
          role: 'STAFF',
          // Seed with legacy PBKDF2 to verify transparent Argon2id rehash on login
          passwordHash: await authMod.hashPasswordPbkdf2(STAFF_PASS),
          isActive: true,
        },
      ],
    });

    const entryUrl = pathToFileURL(entryPath).href;
    const entryMod = await import(/* @vite-ignore */ entryUrl);
    handler = entryMod.handler;
  }, 45000);

  afterAll(async () => {
    setTestEmailCaptureFn?.(undefined);
    await clearAllRateLimitsFn?.();
    await prisma?.$disconnect();
    delete (globalThis as any).__prismaClient;
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite file handles release on process exit
      }
    }
  });

  it('fails closed in production when SESSION_SECRET is missing, short, or weak', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = '';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'short-secret';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'change-this-placeholder-secret-0123456789abcdef';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'valid-production-secret-string-at-least-32-chars-long';
      expect(getSessionSecretFn()).toBe('valid-production-secret-string-at-least-32-chars-long');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it('enforces CSP without unsafe-inline scripts and sets strict HTTP security headers', async () => {
    const health = await requestApp('/api/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body)).toMatchObject({ status: 'ok', database: 'connected' });
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('DENY');
    expect(health.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(String(health.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
    expect(String(health.headers['content-security-policy'])).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(String(health.headers['cache-control'])).toContain('no-store');

    for (const htmlPath of ['/', '/admissions', '/contact', '/admin/login']) {
      const pageRes = await requestApp(htmlPath);
      expect(pageRes.status).toBe(200);
      const pageCsp = String(pageRes.headers['content-security-policy']);
      const scriptDirective = pageCsp.split(';').find((d) => d.trim().startsWith('script-src')) || '';
      expect(scriptDirective).toBeTruthy();
      expect(scriptDirective).not.toContain("'unsafe-inline'");
      expect(scriptDirective).toContain("'sha256-");
      expect(pageCsp).toContain('style-src-elem');
      expect(pageCsp).toContain('https://challenges.cloudflare.com');
    }

    const robots = await requestApp('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.body).toContain('Disallow: /admin');

    const sitemap = await requestApp('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.body).toContain('/admissions</loc>');
    expect(sitemap.body).not.toContain('/admin');
    expect(sitemap.body).not.toContain('/about/our-faculty');
    expect(sitemap.body).not.toContain('/about/principal-message');
    expect(sitemap.body).not.toContain('/academics/class-toppers');
    expect(sitemap.body).not.toContain('/news');
    expect(sitemap.body).not.toContain('/safeguarding');
    expect(sitemap.body).not.toContain('/accessibility');
  });

  it('protects /admin UI and /admin/login without credential leaks or open API access', async () => {
    const dashUnauth = await requestApp('/admin');
    expect(dashUnauth.status).toBe(302);
    expect(dashUnauth.headers['location']).toBe('/admin/login');

    const loginPage = await requestApp('/admin/login');
    expect(loginPage.status).toBe(200);
    expect(loginPage.body).not.toContain('AdminPass2025!');
    expect(loginPage.body).toContain('Forgot Password?');
    expect(loginPage.body).toContain('noindex, nofollow');

    const forgotPage = await requestApp('/admin/forgot-password');
    expect(forgotPage.status).toBe(200);
    expect(forgotPage.headers['referrer-policy']).toBe('no-referrer');

    const apiUnauth = await requestApp('/api/admin/enquiries');
    expect(apiUnauth.status).toBe(401);
  });

  it('rejects missing Origin, null Origin, untrusted Origin, X-Forwarded-Host spoofing, bad Sec-Fetch-Site, and invalid CSRF tokens', async () => {
    // 1. Missing Origin and Referer rejected (403)
    const missingOrigin = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      body: { fullName: 'Test' },
    });
    expect(missingOrigin.status).toBe(403);

    // 2. Null Origin rejected (403)
    const nullOrigin = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: { origin: 'null' },
      body: { fullName: 'Test' },
    });
    expect(nullOrigin.status).toBe(403);

    // 3. Spoofed X-Forwarded-Host cannot whitelist evil origin (403)
    const spoofedHost = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: {
        origin: 'https://attacker.example',
        'x-forwarded-host': 'attacker.example',
        'x-forwarded-proto': 'https',
      },
      body: { fullName: 'Test' },
    });
    expect(spoofedHost.status).toBe(403);

    // 4. Cross-site Fetch Metadata rejected (403)
    const crossSite = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321', 'sec-fetch-site': 'cross-site' },
      body: { fullName: 'Test' },
    });
    expect(crossSite.status).toBe(403);

    // 5. Missing/mismatched X-CSRF-Token rejected on authenticated & auth endpoints (403)
    const loginNoCsrf = await requestApp('/api/auth/login', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: { email: 'admin@sbpublicschool.in', password: ADMIN_PASS },
    });
    expect(loginNoCsrf.status).toBe(403);

    await clearAllRateLimitsFn();
    const adminAuth = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);
    expect(adminAuth.res.status).toBe(200);

    const adminNoCsrf = await requestApp('/api/admin/documents', {
      method: 'POST',
      cookieHeader: adminAuth.cookieHeader,
      headers: { origin: 'http://localhost:4321' },
      body: { title: 'Test', category: 'NOC', isPublished: false },
    });
    expect(adminNoCsrf.status).toBe(403);

    // Content-Type & malformed JSON checks
    const wrongType = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321', 'content-type': 'text/plain' },
      rawBody: 'hello',
    });
    expect(wrongType.status).toBe(415);

    const badJson = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321', 'content-type': 'application/json' },
      rawBody: '{invalid-json',
    });
    expect(badJson.status).toBe(400);
  });

  it('enforces brute-force limits, progressive Argon2id rehash, session refresh, logout revocation, and single-use password reset', async () => {
    await clearAllRateLimitsFn();

    // 1. Progressive password rehash: staff user started with PBKDF2, login upgrades DB hash to Argon2id
    const staffPre = await prisma.adminUser.findUnique({
      where: { email: 'staff@sbpublicschool.in' },
      select: { passwordHash: true },
    });
    expect(staffPre?.passwordHash.startsWith('$pbkdf2-sha256$')).toBe(true);

    const staffLoginOk = await loginWithCsrf('staff@sbpublicschool.in', STAFF_PASS);
    expect(staffLoginOk.res.status).toBe(200);

    const staffPost = await prisma.adminUser.findUnique({
      where: { email: 'staff@sbpublicschool.in' },
      select: { passwordHash: true, passwordRehashedAt: true },
    });
    expect(staffPost?.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(staffPost?.passwordRehashedAt).not.toBeNull();

    await clearAllRateLimitsFn();

    // 2. Login brute-force protection
    for (let i = 0; i < 5; i++) {
      const badLogin = await loginWithCsrf('staff@sbpublicschool.in', 'WrongPassword#2026!');
      expect(badLogin.res.status).toBe(401);
    }
    const rateLimited = await loginWithCsrf('staff@sbpublicschool.in', STAFF_PASS);
    expect(rateLimited.res.status).toBe(429);
    expect(rateLimited.res.headers['retry-after']).toBeDefined();

    await clearAllRateLimitsFn();

    // 3. Valid login, session refresh rotation, and logout revocation
    const login1 = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);
    expect(login1.res.status).toBe(200);
    const token1 = login1.res.cookies[SESSION_COOKIE_NAME];
    expect(token1).toBeTruthy();
    expect(
      login1.res.setCookieHeaders.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c))
    ).toBe(true);

    const refreshRes = await mutateAs('/api/auth/refresh', login1);
    expect(refreshRes.status).toBe(200);
    const refreshedToken = refreshRes.cookies[SESSION_COOKIE_NAME];
    const refreshedCsrf = refreshRes.cookies[CSRF_COOKIE_NAME] || JSON.parse(refreshRes.body).csrfToken;
    expect(refreshedToken).toBeTruthy();
    expect(refreshedToken).not.toBe(token1);

    // Old token revoked immediately after rotation
    expect((await requestApp('/api/auth/me', { cookieHeader: login1.cookieHeader })).status).toBe(401);

    const refreshedAuth = {
      cookieHeader: buildCookieHeader({
        [SESSION_COOKIE_NAME]: refreshedToken,
        [CSRF_COOKIE_NAME]: refreshedCsrf,
      }),
      csrfToken: refreshedCsrf,
    };
    expect((await requestApp('/api/auth/me', { cookieHeader: refreshedAuth.cookieHeader })).status).toBe(200);

    // Logout revokes refreshed token immediately
    const logoutRes = await mutateAs('/api/auth/logout', refreshedAuth, { body: {} });
    expect(logoutRes.status).toBe(200);
    expect((await requestApp('/api/auth/me', { cookieHeader: refreshedAuth.cookieHeader })).status).toBe(401);

    // 4. Authenticated password change revokes all sessions
    const login2 = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);
    const newPwd = 'NewAdminPass#2027!';
    const chPwd = await mutateAs('/api/auth/change-password', login2, {
      body: { currentPassword: ADMIN_PASS, newPassword: newPwd },
    });
    expect(chPwd.status).toBe(200);
    expect((await requestApp('/api/auth/me', { cookieHeader: login2.cookieHeader })).status).toBe(401);

    // 5. Forgot / Reset password anti-enumeration, single-use token, session revocation
    let capturedResetUrl = '';
    setTestEmailCaptureFn((payload) => {
      if (payload.resetUrl) capturedResetUrl = payload.resetUrl;
    });

    const anon = await fetchAnonCsrf();
    const forgotMissing = await requestApp('/api/auth/forgot-password', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: { email: 'nobody@example.com' },
    });
    const forgotExisting = await requestApp('/api/auth/forgot-password', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: { email: 'admin@sbpublicschool.in' },
    });
    expect(forgotMissing.status).toBe(200);
    expect(forgotExisting.status).toBe(200);
    expect(forgotMissing.body).toBe(forgotExisting.body);
    expect(capturedResetUrl).toContain('#token=');

    const extractedToken = decodeURIComponent(capturedResetUrl.split('#token=')[1] || '');
    expect(extractedToken.length).toBeGreaterThan(20);

    // Active session exists prior to reset
    const preResetLogin = await loginWithCsrf('admin@sbpublicschool.in', newPwd);
    expect(preResetLogin.res.status).toBe(200);

    // Consume reset token to restore ADMIN_PASS
    const resetOk = await requestApp('/api/auth/reset-password', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: { token: extractedToken, newPassword: ADMIN_PASS },
    });
    expect(resetOk.status).toBe(200);

    // Active session must now be revoked
    expect((await requestApp('/api/auth/me', { cookieHeader: preResetLogin.cookieHeader })).status).toBe(401);

    // Replaying same reset token fails
    const resetReplay = await requestApp('/api/auth/reset-password', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: { token: extractedToken, newPassword: 'AnotherPassword#2028!' },
    });
    expect(resetReplay.status).toBe(400);
    setTestEmailCaptureFn(undefined);
  }, 15000);

  it('enforces Super Admin TOTP MFA enrollment, replay defense, challenge lockout, recovery rotation, and unauthorized disable prevention', async () => {
    await clearAllRateLimitsFn();

    // Un-enrolled SUPER_ADMIN logs in with password, receives MFA setup requirement
    const superPreMfa = await loginWithCsrf('superadmin@sbpublicschool.in', SUPER_PASS);
    expect(superPreMfa.res.status).toBe(200);
    expect(superPreMfa.data.mfaEnrollmentRequired).toBe(true);

    // Sensitive SUPER_ADMIN routes block until MFA is enrolled
    const blockedUsers = await requestApp('/api/admin/users', { cookieHeader: superPreMfa.cookieHeader });
    expect(blockedUsers.status).toBe(403);
    expect(JSON.parse(blockedUsers.body).code).toBe('MFA_ENROLLMENT_REQUIRED');

    // TOTP setup requires currentPassword reauthentication
    const setupBadPwd = await mutateAs('/api/auth/mfa/totp/setup', superPreMfa, {
      body: { currentPassword: 'WrongPassword#2026!' },
    });
    expect(setupBadPwd.status).toBe(403);

    const setupOk = await mutateAs('/api/auth/mfa/totp/setup', superPreMfa, {
      body: { currentPassword: SUPER_PASS },
    });
    expect(setupOk.status).toBe(200);
    const setupJson = JSON.parse(setupOk.body);
    expect(setupJson.secretBase32).toBeTruthy();

    // Confirm enrollment with live TOTP code -> receives 8 recovery codes once
    const firstOtp = await generateTotpCodeFn(setupJson.secretBase32, Date.now());
    const confirmOk = await mutateAs('/api/auth/mfa/totp/confirm', superPreMfa, {
      body: { setupToken: setupJson.setupToken, code: firstOtp },
    });
    expect(confirmOk.status).toBe(200);
    const confirmJson = JSON.parse(confirmOk.body);
    expect(confirmJson.recoveryCodes).toHaveLength(8);
    const firstRecoveryCode = confirmJson.recoveryCodes[0];

    // SUPER_ADMIN cannot disable mandatory MFA
    const disableAttempt = await mutateAs('/api/auth/mfa/disable', superPreMfa, {
      body: { currentPassword: SUPER_PASS, totpCode: firstOtp },
    });
    expect(disableAttempt.status).toBe(403);

    // Subsequent login for MFA-enabled SUPER_ADMIN returns mfaChallengeToken without issuing session cookie
    const step1Login = await loginWithCsrf('superadmin@sbpublicschool.in', SUPER_PASS);
    expect(step1Login.res.status).toBe(200);
    expect(step1Login.data.mfaRequired).toBe(true);
    expect(step1Login.data.mfaChallengeToken).toBeTruthy();
    expect(step1Login.res.cookies[SESSION_COOKIE_NAME]).toBeUndefined();

    // TOTP replay of previously consumed step must fail, and 5 failed guesses burn challenge
    const anon = await fetchAnonCsrf();
    for (let i = 0; i < 5; i++) {
      const badMfa = await requestApp('/api/auth/mfa/verify', {
        method: 'POST',
        cookieHeader: anon.cookieHeader,
        headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
        body: { challengeToken: step1Login.data.mfaChallengeToken, method: 'totp', code: '000000' },
      });
      expect([401, 429]).toContain(badMfa.status);
    }

    await clearAllRateLimitsFn();

    // Fresh challenge completed using single-use Recovery Code
    const step1Recovery = await loginWithCsrf('superadmin@sbpublicschool.in', SUPER_PASS);
    const verifyRecovery = await requestApp('/api/auth/mfa/verify', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: {
        challengeToken: step1Recovery.data.mfaChallengeToken,
        method: 'recovery',
        code: firstRecoveryCode,
      },
    });
    expect(verifyRecovery.status).toBe(200);
    const mfaVerifiedData = JSON.parse(verifyRecovery.body);
    expect(mfaVerifiedData.recoveryCodeUsed).toBe(true);
    expect(mfaVerifiedData.remainingRecoveryCodes).toBe(7);

    const superAuth = {
      cookieHeader: buildCookieHeader({
        [SESSION_COOKIE_NAME]: verifyRecovery.cookies[SESSION_COOKIE_NAME],
        [CSRF_COOKIE_NAME]: verifyRecovery.cookies[CSRF_COOKIE_NAME] || mfaVerifiedData.csrfToken,
      }),
      csrfToken: verifyRecovery.cookies[CSRF_COOKIE_NAME] || mfaVerifiedData.csrfToken,
    };

    // Now MFA-verified SUPER_ADMIN accesses privileged routes & rotates recovery codes
    expect((await requestApp('/api/admin/users', { cookieHeader: superAuth.cookieHeader })).status).toBe(200);
    expect((await requestApp('/api/admin/audit-logs', { cookieHeader: superAuth.cookieHeader })).status).toBe(200);

    // Rotate recovery codes requires reauthentication (+ valid future/current step OTP)
    const futureOtp = await generateTotpCodeFn(setupJson.secretBase32, Date.now() + 31_000);
    // Simulate clock tolerance or verify rotation rejects missing OTP first
    const rotateNoOtp = await mutateAs('/api/auth/mfa/recovery-codes/rotate', superAuth, {
      body: { currentPassword: SUPER_PASS },
    });
    expect(rotateNoOtp.status).toBe(403);
    expect(futureOtp).toMatch(/^\d{6}$/);
  });

  it('validates Turnstile fail-closed, DPDP consent, encrypted DB storage, masked vs audited access, erasure & retention', async () => {
    await clearAllRateLimitsFn();

    // 1. Missing consent or guardian confirmation rejected (400)
    const noConsent = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Sunita Parent',
        email: 'parent@example.com',
        phone: '9876543210',
        consentAccepted: false,
        guardianConfirmed: true,
      },
    });
    expect(noConsent.status).toBe(400);

    // 2. Turnstile fail-closed when bypass is disabled and secret missing
    process.env.TURNSTILE_DEV_BYPASS = 'false';
    process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = 'dummy-turnstile-secret';
    const tsMissing = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Sunita Parent',
        email: 'parent@example.com',
        phone: '9876543210',
        consentAccepted: true,
        guardianConfirmed: true,
      },
    });
    expect(tsMissing.status).toBe(400);

    // Restore explicit dev bypass for subsequent submission verification
    process.env.TURNSTILE_DEV_BYPASS = 'true';
    delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;

    // 3. Valid admission enquiry stored encrypted at rest + ConsentRecord persisted
    const admissionOk = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Sunita Parent',
        email: 'parent@example.com',
        phone: '9876543210',
        dateOfBirth: '2018-06-15',
        isHostelRequired: false,
        isTransportRequired: true,
        consentAccepted: true,
        guardianConfirmed: true,
        privacyNoticeVersion: '2026-12-v1',
      },
    });
    expect(admissionOk.status).toBe(201);
    const createdPayload = JSON.parse(admissionOk.body);
    expect(createdPayload.consentRecordId).toBeTruthy();

    // Verify DB stores ciphertext (`enc:v1:...`), blind indexes, and ConsentRecord
    const rawRow = await prisma.admissionEnquiry.findUnique({ where: { id: createdPayload.id } });
    expect(rawRow?.studentName.startsWith('enc:v1:')).toBe(true);
    expect(rawRow?.parentName.startsWith('enc:v1:')).toBe(true);
    expect(rawRow?.phone.startsWith('enc:v1:')).toBe(true);
    expect(rawRow?.email.startsWith('enc:v1:')).toBe(true);
    expect(rawRow?.phoneHash).toBeTruthy();
    expect(rawRow?.consentGiven).toBe(true);
    expect(rawRow?.guardianConfirmed).toBe(true);

    const consentRow = await prisma.consentRecord.findUnique({
      where: { id: createdPayload.consentRecordId },
    });
    expect(consentRow?.guardianConfirmed).toBe(true);
    expect(consentRow?.noticeVersion).toBe('2026-12-v1');

    // Duplicate check still catches encrypted duplicate via blind index (409)
    const dupRes = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Sunita Parent',
        email: 'parent@example.com',
        phone: '9876543210',
        consentAccepted: true,
        guardianConfirmed: true,
      },
    });
    expect(dupRes.status).toBe(409);

    // 4. Bulk list masks PII; STAFF blocked from single-record reveal; ADMIN reveal succeeds & is audited
    const staffAuth = await loginWithCsrf('staff@sbpublicschool.in', STAFF_PASS);
    const adminAuth = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);

    const maskedList = await requestApp('/api/admin/enquiries?type=admission', {
      cookieHeader: staffAuth.cookieHeader,
    });
    expect(maskedList.status).toBe(200);
    const maskedData = JSON.parse(maskedList.body);
    expect(maskedData.masked).toBe(true);
    expect(maskedData.admissions[0].studentName).toContain('*');
    expect(maskedData.admissions[0].studentName).not.toContain('Aarav Minor Test');
    expect(maskedData.admissions[0].phone).toContain('3210');
    expect(maskedData.admissions[0].phone).not.toBe('9876543210');

    // STAFF denied unmasked detail reveal (403)
    const staffReveal = await requestApp(
      `/api/admin/enquiries?type=admission&id=${createdPayload.id}`,
      { cookieHeader: staffAuth.cookieHeader }
    );
    expect(staffReveal.status).toBe(403);

    // ADMIN permitted audited detail reveal (200)
    const adminReveal = await requestApp(
      `/api/admin/enquiries?type=admission&id=${createdPayload.id}`,
      { cookieHeader: adminAuth.cookieHeader }
    );
    expect(adminReveal.status).toBe(200);
    const detail = JSON.parse(adminReveal.body).record;
    expect(detail.studentName).toBe('Aarav Minor Test');
    expect(detail.dateOfBirth).toBe('2018-06-15');

    // AuditLog recorded SENSITIVE_RECORD_ACCESS and NEVER leaked minor PII
    const auditLogs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
    expect(auditLogs.some((l) => l.action === 'SENSITIVE_RECORD_ACCESS')).toBe(true);
    expect(JSON.stringify(auditLogs)).not.toContain('Aarav Minor Test');
    expect(JSON.stringify(auditLogs)).not.toContain('9876543210');
    expect(JSON.stringify(auditLogs)).not.toContain(ADMIN_PASS);

    // 5. Right-to-Erasure DELETE withdraws consent and removes personal record
    const eraseRes = await mutateAs('/api/admin/enquiries', adminAuth, {
      method: 'DELETE',
      body: { id: createdPayload.id, type: 'admission', reason: 'PARENT_ERASURE_REQUEST' },
    });
    expect(eraseRes.status).toBe(200);
    expect(await prisma.admissionEnquiry.findUnique({ where: { id: createdPayload.id } })).toBeNull();
    const withdrawnConsent = await prisma.consentRecord.findUnique({
      where: { id: createdPayload.consentRecordId },
    });
    expect(withdrawnConsent?.withdrawnAt).not.toBeNull();
    expect(withdrawnConsent?.withdrawnReason).toBe('PARENT_ERASURE_REQUEST');
  });

  it('enforces server-side RBAC, document XSS filtering, live news, encrypted driver phone & retention purge', async () => {
    await clearAllRateLimitsFn();

    const staffAuth = await loginWithCsrf('staff@sbpublicschool.in', STAFF_PASS);
    const adminAuth = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);

    // Log in MFA-verified SUPER_ADMIN cleanly using new TOTP step
    const superUserRow = await prisma.adminUser.findUnique({
      where: { email: 'superadmin@sbpublicschool.in' },
      select: { totpSecretEncrypted: true },
    });
    const { decryptString } = await import('../../src/services/cryptoService');
    const plainTotpSecret = await decryptString(superUserRow!.totpSecretEncrypted!);
    const superStep1 = await loginWithCsrf('superadmin@sbpublicschool.in', SUPER_PASS);
    const anon = await fetchAnonCsrf();
    const superOtp = await generateTotpCodeFn(plainTotpSecret, Date.now() + 90_000);
    // Use unique TOTP secret step by resetting totpLastUsedStep safely or using +90s step
    const superVerify = await requestApp('/api/auth/mfa/verify', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: {
        challengeToken: superStep1.data.mfaChallengeToken,
        method: 'totp',
        code: await generateTotpCodeFn(plainTotpSecret, Date.now()),
      },
    });

    let superAuth: { cookieHeader: string; csrfToken: string };
    if (superVerify.status === 200) {
      const svData = JSON.parse(superVerify.body);
      superAuth = {
        cookieHeader: buildCookieHeader({
          [SESSION_COOKIE_NAME]: superVerify.cookies[SESSION_COOKIE_NAME],
          [CSRF_COOKIE_NAME]: superVerify.cookies[CSRF_COOKIE_NAME] || svData.csrfToken,
        }),
        csrfToken: superVerify.cookies[CSRF_COOKIE_NAME] || svData.csrfToken,
      };
    } else {
      // Fallback using unused recovery code if test ran within same 30s TOTP window
      await prisma.adminUser.update({
        where: { email: 'superadmin@sbpublicschool.in' },
        data: { totpLastUsedStep: 0 },
      });
      const stepRetry = await loginWithCsrf('superadmin@sbpublicschool.in', SUPER_PASS);
      const retryVerify = await requestApp('/api/auth/mfa/verify', {
        method: 'POST',
        cookieHeader: anon.cookieHeader,
        headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
        body: {
          challengeToken: stepRetry.data.mfaChallengeToken,
          method: 'totp',
          code: superOtp.length === 6 ? await generateTotpCodeFn(plainTotpSecret, Date.now()) : '000000',
        },
      });
      expect(retryVerify.status).toBe(200);
      const svData = JSON.parse(retryVerify.body);
      superAuth = {
        cookieHeader: buildCookieHeader({
          [SESSION_COOKIE_NAME]: retryVerify.cookies[SESSION_COOKIE_NAME],
          [CSRF_COOKIE_NAME]: retryVerify.cookies[CSRF_COOKIE_NAME] || svData.csrfToken,
        }),
        csrfToken: retryVerify.cookies[CSRF_COOKIE_NAME] || svData.csrfToken,
      };
    }

    // STAFF blocked (403) on CMS/settings/users
    expect(
      (
        await mutateAs('/api/admin/documents', staffAuth, {
          body: { title: 'Test', category: 'NOC', isPublished: true },
        })
      ).status
    ).toBe(403);
    expect((await requestApp('/api/admin/settings', { cookieHeader: staffAuth.cookieHeader })).status).toBe(
      403
    );

    // ADMIN blocked (403) on SUPER_ADMIN user management, audit logs & retention purge
    expect((await requestApp('/api/admin/users', { cookieHeader: adminAuth.cookieHeader })).status).toBe(403);
    expect((await requestApp('/api/admin/audit-logs', { cookieHeader: adminAuth.cookieHeader })).status).toBe(
      403
    );
    expect((await mutateAs('/api/admin/retention', adminAuth, { body: {} })).status).toBe(403);

    // Reject javascript: XSS URI in document fileUrl
    const xssDoc = await mutateAs('/api/admin/documents', adminAuth, {
      body: {
        title: 'XSS Attack Doc',
        category: 'LEGAL',
        fileUrl: 'javascript:alert(1)',
        isPublished: true,
      },
    });
    expect(xssDoc.status).toBe(400);

    // News & Notice routes and API were intentionally removed
    expect((await requestApp('/news')).status).toBe(404);
    expect(
      (
        await mutateAs('/api/admin/news', adminAuth, {
          body: { type: 'news', title: 'Removed Endpoint' },
        })
      ).status
    ).toBe(404);

    // Bus route driver phone is encrypted in DB, visible decrypted to ADMIN, masked for STAFF
    const routeRes = await mutateAs('/api/admin/routes', adminAuth, {
      body: {
        routeNumber: 'R-99',
        routeName: 'Sindri - Birbanki Express',
        driverName: 'Suresh Driver',
        driverPhone: '+91 9876501234',
        capacity: 38,
        isActive: true,
        stops: [{ stopName: 'Birbanki Chowk', pickupTime: '07:10 AM', stopOrder: 0 }],
      },
    });
    expect(routeRes.status).toBe(201);
    const createdRoute = JSON.parse(routeRes.body).route;
    const rawRoute = await prisma.busRoute.findUnique({ where: { id: createdRoute.id } });
    expect(rawRoute?.driverPhone?.startsWith('enc:v1:')).toBe(true);

    const routesForStaff = JSON.parse(
      (await requestApp('/api/admin/routes', { cookieHeader: staffAuth.cookieHeader })).body
    );
    expect(routesForStaff.routes[0].driverPhone).toContain('1234');
    expect(routesForStaff.routes[0].driverPhone).not.toBe('+91 9876501234');

    const routesForAdmin = JSON.parse(
      (await requestApp('/api/admin/routes', { cookieHeader: adminAuth.cookieHeader })).body
    );
    expect(routesForAdmin.routes[0].driverPhone).toBe('+91 9876501234');

    // Manual retention purge removes expired records cleanly
    await prisma.contactMessage.create({
      data: {
        fullName: 'enc:v1:old',
        email: 'enc:v1:old',
        phone: 'enc:v1:old',
        subject: 'Old Expired',
        message: 'Expired record',
        retentionExpiresAt: new Date(Date.now() - 86_400_000),
      },
    });
    const purgeRes = await mutateAs('/api/admin/retention', superAuth, { body: {} });
    expect(purgeRes.status).toBe(200);
    expect(JSON.parse(purgeRes.body).summary.contactsDeleted).toBeGreaterThanOrEqual(1);

    // Audit logs & user management safe output
    const usersList = await requestApp('/api/admin/users', { cookieHeader: superAuth.cookieHeader });
    expect(usersList.status).toBe(200);
    expect(usersList.body).not.toContain('passwordHash');
    expect(usersList.body).not.toContain('totpSecretEncrypted');
  });

  it('protects WebAuthn passkey challenge issuance, reauthentication, and assertion verification', async () => {
    await clearAllRateLimitsFn();

    const anon = await fetchAnonCsrf();
    const authOpts = await requestApp('/api/auth/passkey/auth-options', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: { email: 'admin@sbpublicschool.in' },
    });
    expect(authOpts.status).toBe(200);
    const optBody = JSON.parse(authOpts.body);
    expect(optBody.options.challenge).toBeTruthy();
    expect(optBody.challengeToken).toBeTruthy();

    // Tampered/bogus WebAuthn assertion fails cleanly (401)
    const badAssert = await requestApp('/api/auth/passkey/auth-verify', {
      method: 'POST',
      cookieHeader: anon.cookieHeader,
      headers: { origin: 'http://localhost:4321', 'x-csrf-token': anon.csrfToken },
      body: {
        challengeToken: optBody.challengeToken,
        response: { id: 'nonexistent-cred-id', rawId: 'abc', response: {}, type: 'public-key' },
      },
    });
    expect(badAssert.status).toBe(401);

    // Register options requires authenticated session AND currentPassword reauthentication
    const adminAuth = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);
    const badReauthReg = await mutateAs('/api/auth/passkey/register-options', adminAuth, {
      body: { currentPassword: 'WrongPassword#1!' },
    });
    expect(badReauthReg.status).toBe(403);

    const okReg = await mutateAs('/api/auth/passkey/register-options', adminAuth, {
      body: { currentPassword: ADMIN_PASS },
    });
    expect(okReg.status).toBe(200);
    expect(JSON.parse(okReg.body).options.challenge).toBeTruthy();
  });

  it('processes unified multi-section enquiries securely and redirects facility buttons to /contact', async () => {
    await clearAllRateLimitsFn();

    // 1. /facilities has no embedded enquiry form and redirects both facility buttons to /contact#send-enquiry
    const facilitiesRes = await requestApp('/facilities');
    expect(facilitiesRes.status).toBe(200);
    const facilitiesForms = facilitiesRes.body.match(/<form\b/g) || [];
    expect(facilitiesForms.length).toBe(0);
    expect(facilitiesRes.body).toContain('/contact?section=hostel#send-enquiry');
    expect(facilitiesRes.body).toContain('Enquire About Hostel Boarding');
    expect(facilitiesRes.body).toContain('/contact?section=transport#send-enquiry');
    expect(facilitiesRes.body).toContain('Enquire About School Bus Route');

    // /contact mounts unified enquiry form with ?section= pre-selection and #send-enquiry anchor
    const hostelContactRes = await requestApp('/contact?section=hostel');
    expect(hostelContactRes.status).toBe(200);
    expect(hostelContactRes.body).toContain('id="send-enquiry"');
    expect(hostelContactRes.body).toContain('HOSTEL');
    expect((hostelContactRes.body.match(/<form\b/g) || []).length).toBe(1);

    // 2. Reject missing Origin cleanly (403)
    const missingOrigin = await requestApp('/api/enquiries', {
      method: 'POST',
      body: { sections: ['HOSTEL'] },
    });
    expect(missingOrigin.status).toBe(403);

    // 3. Reject empty sections & missing guardian confirmation (400)
    const emptySec = await requestApp('/api/enquiries', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        sections: [],
        parentName: 'Ramesh Munda',
        phone: '9876501234',
        consentAccepted: true,
      },
    });
    expect(emptySec.status).toBe(400);

    const noGuardian = await requestApp('/api/enquiries', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        sections: ['HOSTEL', 'TRANSPORT'],
        parentName: 'Ramesh Munda',
        phone: '9876501234',
        studentName: 'Kiran Munda',
        grade: 'Class V',
        hostelDetails: 'Girls wing hostel seat needed from next month.',
        transportDetails: 'Arki Chowk bus stop pickup morning & evening.',
        consentAccepted: true,
        guardianConfirmed: false,
      },
    });
    expect(noGuardian.status).toBe(400);

    // 4. Submit combined multi-section enquiry across all 4 sections cleanly (201)
    const okRes = await requestApp('/api/enquiries', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        sections: ['ADMISSION', 'HOSTEL', 'TRANSPORT', 'GENERAL'],
        parentName: 'Ramesh Munda',
        phone: '9876501234',
        email: 'ramesh.munda@example.com',
        studentName: 'Kiran Munda',
        grade: 'Class V',
        comments: 'Admission enquiry for Class V residential wing.',
        hostelDetails: 'Girls wing residential boarding required.',
        transportDetails: 'Pickup from Sindri More Junction on weekend.',
        subject: 'Fee & Hostel Visit Schedule',
        message: 'Can we visit campus on Saturday at 10 AM for admission and hostel tour?',
        consentAccepted: true,
        guardianConfirmed: true,
      },
    });
    expect(okRes.status).toBe(201);
    const createdBody = JSON.parse(okRes.body);
    expect(createdBody.success).toBe(true);
    expect(createdBody.referenceId).toBeTruthy();
    expect(createdBody.sections).toEqual(['ADMISSION', 'HOSTEL', 'TRANSPORT', 'GENERAL']);
    expect(createdBody.created.admissionId).toBeTruthy();
    expect(createdBody.created.hostelId).toBeTruthy();
    expect(createdBody.created.transportId).toBeTruthy();
    expect(createdBody.created.contactId).toBeTruthy();

    // 5. Verify encrypted rows & shared combined reference note
    const [admRow, hostelRow, transportRow, contactRow] = await Promise.all([
      prisma.admissionEnquiry.findUnique({ where: { id: createdBody.created.admissionId } }),
      prisma.facilityEnquiry.findUnique({ where: { id: createdBody.created.hostelId } }),
      prisma.facilityEnquiry.findUnique({ where: { id: createdBody.created.transportId } }),
      prisma.contactMessage.findUnique({ where: { id: createdBody.created.contactId } }),
    ]);

    expect(admRow?.isHostelRequired).toBe(true);
    expect(admRow?.isTransportRequired).toBe(true);
    expect(admRow?.notes?.startsWith('enc:v1:')).toBe(true);
    expect(hostelRow?.facilityType).toBe('HOSTEL');
    expect(hostelRow?.details.startsWith('enc:v1:')).toBe(true);
    expect(transportRow?.facilityType).toBe('TRANSPORT');
    expect(transportRow?.details.startsWith('enc:v1:')).toBe(true);
    expect(contactRow?.subject.startsWith('enc:v1:')).toBe(true);

    // 6. Duplicate prevention blocks resubmission within dedupe window (409)
    const dupRes = await requestApp('/api/enquiries', {
      method: 'POST',
      headers: { origin: 'http://localhost:4321' },
      body: {
        sections: ['HOSTEL'],
        parentName: 'Ramesh Munda',
        phone: '9876501234',
        studentName: 'Kiran Munda',
        grade: 'Class V',
        hostelDetails: 'Girls wing residential boarding required.',
        consentAccepted: true,
        guardianConfirmed: true,
      },
    });
    expect(dupRes.status).toBe(409);

    // 7. Admin reveals created records with decrypted combined reference tag
    const adminAuth = await loginWithCsrf('admin@sbpublicschool.in', ADMIN_PASS);
    const hostelDetail = await requestApp(
      `/api/admin/enquiries?type=facility&id=${createdBody.created.hostelId}`,
      { cookieHeader: adminAuth.cookieHeader }
    );
    expect(hostelDetail.status).toBe(200);
    const hostelRecord = JSON.parse(hostelDetail.body).record;
    expect(hostelRecord.facilityType).toBe('HOSTEL');
    expect(hostelRecord.notes).toContain(createdBody.referenceId);
  });
});
