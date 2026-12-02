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

describe('End-to-End SSR, API Security, RBAC & CMS Integration Tests', () => {
  let tempDir = '';
  let dbPath = '';
  let prisma: PrismaClient;
  let handler: (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => void;
  let SESSION_COOKIE_NAME = 'sb_admin_session';
  let getSessionSecretFn: () => string;
  let clearAllRateLimitsFn: () => void;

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
        const hdrs =
          typeof statusMsgOrHeaders === 'object' ? statusMsgOrHeaders : maybeHeaders;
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
    process.env.ALLOW_INSECURE_LOCAL_HTTP = 'true';
    process.env.ASTRO_NODE_AUTOSTART = 'disabled';
    process.env.PUBLIC_SITE_URL = 'http://localhost:4321';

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
    SESSION_COOKIE_NAME = authMod.SESSION_COOKIE_NAME;
    getSessionSecretFn = authMod.getSessionSecret;
    clearAllRateLimitsFn = rateMod.clearAllRateLimits;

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
          fullName: 'Office Staff',
          role: 'STAFF',
          passwordHash: await authMod.hashPassword(STAFF_PASS),
          isActive: true,
        },
      ],
    });

    const entryUrl = pathToFileURL(entryPath).href;
    const entryMod = await import(/* @vite-ignore */ entryUrl);
    handler = entryMod.handler;
  }, 45000);

  afterAll(async () => {
    clearAllRateLimitsFn?.();
    await prisma?.$disconnect();
    delete (globalThis as any).__prismaClient;
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite file handles inside the SSR bundle release on process exit
      }
    }
  });

  it('fails closed in production when SESSION_SECRET is missing, short, or known dev secret', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = '';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'short-secret';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'sb-school-dev-secret-key-32chars-minimum-security-token-xyz';
      expect(() => getSessionSecretFn()).toThrow(/FATAL/);

      process.env.SESSION_SECRET = 'valid-production-secret-string-at-least-32-chars-long';
      expect(getSessionSecretFn()).toBe('valid-production-secret-string-at-least-32-chars-long');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.SESSION_SECRET = prevSecret;
    }
  });

  it('serves /api/health, security headers, robots.txt, and sitemap.xml without exposing admin routes', async () => {
    const health = await requestApp('/api/health');
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body)).toMatchObject({ status: 'ok', database: 'connected' });
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('DENY');
    expect(String(health.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
    expect(String(health.headers['cache-control'])).toContain('no-store');

    const robots = await requestApp('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.body).toContain('Disallow: /admin');
    expect(robots.body).toContain('Sitemap:');

    const sitemap = await requestApp('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.body).toContain('<urlset');
    expect(sitemap.body).toContain('/admissions</loc>');
    expect(sitemap.body).not.toContain('/admin');
  });

  it('renders public pages cleanly with explicit image dimensions and skip link', async () => {
    const pagesToCheck = [
      '/',
      '/about',
      '/academics',
      '/facilities',
      '/admissions',
      '/contact',
      '/gallery',
      '/news',
    ];

    for (const pagePath of pagesToCheck) {
      const res = await requestApp(pagePath);
      expect(res.status, `Expected 200 on ${pagePath}`).toBe(200);
      expect(res.body).toContain('href="#main-content"');

      const imgTags = res.body.match(/<img\b[^>]*>/gi) || [];
      const imgsMissingDims = imgTags.filter(
        (tag) => !/\bwidth=/.test(tag) || !/\bheight=/.test(tag)
      );
      expect(imgsMissingDims, `Missing width/height on ${pagePath}: ${imgsMissingDims.join(' | ')}`).toHaveLength(0);
    }
  });

  it('protects /admin UI and /admin/login without credential leaks or open API access', async () => {
    const dashUnauth = await requestApp('/admin');
    expect(dashUnauth.status).toBe(302);
    expect(dashUnauth.headers['location']).toBe('/admin/login');

    const loginPage = await requestApp('/admin/login');
    expect(loginPage.status).toBe(200);
    expect(loginPage.body).not.toContain('AdminPass2025!');
    expect(loginPage.body).not.toContain('fillCredsBtn');
    expect(loginPage.body).toContain('noindex, nofollow');

    const apiUnauth = await requestApp('/api/admin/enquiries');
    expect(apiUnauth.status).toBe(401);
  });

  it('enforces CSRF Origin check, Content-Type 415, and malformed JSON 400', async () => {
    const csrfBlocked = await requestApp('/api/enquiries/contact', {
      method: 'POST',
      headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
      body: { fullName: 'Test' },
    });
    expect(csrfBlocked.status).toBe(403);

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

  it('enforces login rate limiting, DB session revocation on logout & password change', async () => {
    clearAllRateLimitsFn();

    for (let i = 0; i < 5; i++) {
      const badLogin = await requestApp('/api/auth/login', {
        method: 'POST',
        body: { email: 'staff@sbpublicschool.in', password: 'WrongPassword1!' },
      });
      expect(badLogin.status).toBe(401);
    }

    const rateLimited = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'staff@sbpublicschool.in', password: STAFF_PASS },
    });
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.headers['retry-after']).toBeDefined();

    clearAllRateLimitsFn();

    // Valid login
    const loginRes = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@sbpublicschool.in', password: ADMIN_PASS },
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.cookies[SESSION_COOKIE_NAME];
    expect(token).toBeTruthy();
    expect(loginRes.setCookieHeaders.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c))).toBe(true);

    const cookieHeader = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
    const meOk = await requestApp('/api/auth/me', { cookieHeader });
    expect(meOk.status).toBe(200);

    // Logout revokes token immediately even if attacker replays captured cookie
    const logoutRes = await requestApp('/api/auth/logout', { method: 'POST', cookieHeader });
    expect(logoutRes.status).toBe(200);

    const replayAfterLogout = await requestApp('/api/auth/me', { cookieHeader });
    expect(replayAfterLogout.status).toBe(401);

    // Re-login and test password change invalidating previous token
    const loginRes2 = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@sbpublicschool.in', password: ADMIN_PASS },
    });
    const oldToken = loginRes2.cookies[SESSION_COOKIE_NAME];
    const oldCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(oldToken)}`;

    const newPwd = 'NewAdminPass#2027!';
    const chPwd = await requestApp('/api/auth/change-password', {
      method: 'POST',
      cookieHeader: oldCookie,
      body: { currentPassword: ADMIN_PASS, newPassword: newPwd },
    });
    expect(chPwd.status).toBe(200);
    const newToken = chPwd.cookies[SESSION_COOKIE_NAME];
    expect(newToken).toBeTruthy();
    expect(newToken).not.toBe(oldToken);

    const replayOldCookie = await requestApp('/api/auth/me', { cookieHeader: oldCookie });
    expect(replayOldCookie.status).toBe(401);

    const useNewCookie = await requestApp('/api/auth/me', {
      cookieHeader: `${SESSION_COOKIE_NAME}=${encodeURIComponent(newToken)}`,
    });
    expect(useNewCookie.status).toBe(200);

    // Restore original ADMIN_PASS for subsequent RBAC tests
    await requestApp('/api/auth/change-password', {
      method: 'POST',
      cookieHeader: `${SESSION_COOKIE_NAME}=${encodeURIComponent(newToken)}`,
      body: { currentPassword: newPwd, newPassword: ADMIN_PASS },
    });
  });

  it('validates public enquiry submissions, blocks Turnstile bypass & duplicates, and avoids minor PII in audit logs', async () => {
    clearAllRateLimitsFn();

    // Enforce Turnstile when secret is set
    process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = 'dummy-turnstile-secret';
    const turnstileRejected = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      body: {
        studentName: 'Aarav Kumari',
        applyingForGrade: 'Class II',
        parentName: 'Ramesh Kumar',
        email: 'parent@example.com',
        phone: '9876543210',
      },
    });
    expect(turnstileRejected.status).toBe(400);
    delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;

    // Valid admission enquiry
    const admissionOk = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Ramesh Guardian',
        email: 'parent@example.com',
        phone: '9876543210',
        isHostelRequired: false,
        isTransportRequired: true,
      },
    });
    expect(admissionOk.status).toBe(201);
    const createdBody = JSON.parse(admissionOk.body);
    expect(createdBody.success).toBe(true);

    // Ensure AuditLog does not expose minor's full name
    const latestLog = await prisma.auditLog.findFirst({
      where: { entityId: createdBody.id },
    });
    expect(latestLog?.details || '').not.toContain('Aarav Minor Test');

    // Duplicate check within 10-minute window returns 409
    const dupRes = await requestApp('/api/enquiries/admission', {
      method: 'POST',
      body: {
        studentName: 'Aarav Minor Test',
        applyingForGrade: 'Class II',
        parentName: 'Ramesh Guardian',
        email: 'parent@example.com',
        phone: '9876543210',
      },
    });
    expect(dupRes.status).toBe(409);
  });

  it('enforces server-side RBAC, document XSS filtering, unpublished disclosure hiding, live news, and route stop transactions', async () => {
    clearAllRateLimitsFn();

    const staffLogin = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'staff@sbpublicschool.in', password: STAFF_PASS },
    });
    const staffCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(staffLogin.cookies[SESSION_COOKIE_NAME])}`;

    const adminLogin = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@sbpublicschool.in', password: ADMIN_PASS },
    });
    const adminCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(adminLogin.cookies[SESSION_COOKIE_NAME])}`;

    const superLogin = await requestApp('/api/auth/login', {
      method: 'POST',
      body: { email: 'superadmin@sbpublicschool.in', password: SUPER_PASS },
    });
    const superCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(superLogin.cookies[SESSION_COOKIE_NAME])}`;

    // STAFF allowed on enquiry triage, blocked (403) on CMS/settings/users
    expect((await requestApp('/api/admin/enquiries', { cookieHeader: staffCookie })).status).toBe(200);
    expect(
      (
        await requestApp('/api/admin/documents', {
          method: 'POST',
          cookieHeader: staffCookie,
          body: { title: 'Test', category: 'NOC', isPublished: true },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await requestApp('/api/admin/settings', {
          method: 'GET',
          cookieHeader: staffCookie,
        })
      ).status
    ).toBe(403);

    // ADMIN allowed on CMS/settings, blocked (403) on SUPER_ADMIN user management & audit logs
    expect((await requestApp('/api/admin/users', { cookieHeader: adminCookie })).status).toBe(403);
    expect((await requestApp('/api/admin/audit-logs', { cookieHeader: adminCookie })).status).toBe(403);

    // Reject javascript: XSS URI in document fileUrl
    const xssDoc = await requestApp('/api/admin/documents', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        title: 'XSS Attack Doc',
        category: 'LEGAL',
        fileUrl: 'javascript:alert(1)',
        isPublished: true,
      },
    });
    expect(xssDoc.status).toBe(400);

    // Unpublished document does not appear publicly; published document does
    const hiddenRes = await requestApp('/api/admin/documents', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        title: 'Internal Secret Compliance Draft',
        category: 'NOC',
        fileUrl: '/docs/internal-draft.pdf',
        isPublished: false,
      },
    });
    expect(hiddenRes.status).toBe(201);

    const visibleRes = await requestApp('/api/admin/documents', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        title: 'Verified Campus Safety Certificate 2026',
        category: 'FIRE_SAFETY',
        fileUrl: '/docs/fire-safety-2026.pdf',
        isVerified: true,
        isPublished: true,
      },
    });
    expect(visibleRes.status).toBe(201);

    const docsList = await requestApp('/api/admin/documents', { cookieHeader: adminCookie });
    expect(docsList.status).toBe(200);
    expect(docsList.body).toContain('Internal Secret Compliance Draft');
    expect(docsList.body).toContain('Verified Campus Safety Certificate 2026');
    expect(docsList.body).toContain('/docs/fire-safety-2026.pdf');

    const removedDisclosure = await requestApp('/mandatory-disclosure');
    expect(removedDisclosure.status).toBe(404);
    expect(removedDisclosure.body).not.toContain('Internal Secret Compliance Draft');
    expect(removedDisclosure.body).not.toContain('Verified Campus Safety Certificate 2026');

    // News & Notice publish appears on /news, /news/[slug], /sitemap.xml, and TopBar on /
    const postRes = await requestApp('/api/admin/news', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        type: 'news',
        title: 'Annual Science Exhibition Results 2026',
        slug: 'annual-science-exhibition-2026',
        category: 'EVENT',
        summary: 'Students showcased working water purification models in Sindri campus.',
        content: 'First paragraph describing the science exhibition.\n\nSecond paragraph celebrating student projects.',
        isPublished: true,
      },
    });
    expect(postRes.status).toBe(201);

    const noticeRes = await requestApp('/api/admin/news', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        type: 'notice',
        title: 'Admissions Open Circular 2026',
        slug: 'admissions-open-circular-2026',
        circularNumber: 'SBPS/2026/01',
        targetAudience: 'PARENTS',
        category: 'ADMINISTRATIVE',
        isImportant: true,
        isPublished: true,
      },
    });
    expect(noticeRes.status).toBe(201);

    const newsListPage = await requestApp('/news');
    expect(newsListPage.status).toBe(200);
    expect(newsListPage.body).toContain('Annual Science Exhibition Results 2026');
    expect(newsListPage.body).toContain('Admissions Open Circular 2026');

    const newsDetailPage = await requestApp('/news/annual-science-exhibition-2026');
    expect(newsDetailPage.status).toBe(200);
    expect(newsDetailPage.body).toContain('First paragraph describing the science exhibition.');

    const homeHtml = await requestApp('/');
    expect(homeHtml.body).toContain('Admissions Open Circular 2026');

    const sitemap = await requestApp('/sitemap.xml');
    expect(sitemap.body).toContain('/news/annual-science-exhibition-2026</loc>');

    // Bus route creation + clearing stops transactionally
    const routeRes = await requestApp('/api/admin/routes', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        routeNumber: 'R-99',
        routeName: 'Sindri - Birbanki Express',
        capacity: 38,
        morningStartTime: '07:05 AM',
        eveningDropTime: '03:00 PM',
        isActive: true,
        stops: [
          { stopName: 'Birbanki Chowk', pickupTime: '07:10 AM', stopOrder: 0 },
          { stopName: 'Arki Market', pickupTime: '07:25 AM', stopOrder: 1 },
        ],
      },
    });
    expect(routeRes.status).toBe(201);
    const createdRoute = JSON.parse(routeRes.body).route;
    expect(createdRoute.stops).toHaveLength(2);

    const routesListRes = await requestApp('/api/admin/routes', { cookieHeader: adminCookie });
    expect(routesListRes.status).toBe(200);
    expect(routesListRes.body).toContain('Sindri - Birbanki Express');
    expect(routesListRes.body).toContain('Birbanki Chowk');

    const facilitiesHtml = await requestApp('/facilities');
    expect(facilitiesHtml.status).toBe(200);
    expect(facilitiesHtml.body).toContain('Enquire for Hostel Accommodation');
    expect(facilitiesHtml.body).toContain('Enquire for School Bus Route');

    // Clear stops with stops: []
    const clearedRoute = await requestApp('/api/admin/routes', {
      method: 'POST',
      cookieHeader: adminCookie,
      body: {
        id: createdRoute.id,
        routeNumber: 'R-99',
        routeName: 'Sindri - Birbanki Express',
        capacity: 38,
        isActive: true,
        stops: [],
      },
    });
    expect(clearedRoute.status).toBe(200);
    expect(JSON.parse(clearedRoute.body).route.stops).toHaveLength(0);

    // SUPER_ADMIN user list never exposes passwordHash and logs exist
    const usersList = await requestApp('/api/admin/users', { cookieHeader: superCookie });
    expect(usersList.status).toBe(200);
    expect(usersList.body).not.toContain('passwordHash');

    const auditRes = await requestApp('/api/admin/audit-logs', { cookieHeader: superCookie });
    expect(auditRes.status).toBe(200);
    expect(JSON.parse(auditRes.body).data.length).toBeGreaterThan(0);
  });
});
