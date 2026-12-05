import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { PassThrough, Writable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PrismaClient } from '@prisma/client';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Public Route Matrix, Links, SEO & WCAG Accessibility Checks', () => {
  let tempDir = '';
  let prisma: PrismaClient;
  let handler: (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => void;

  async function renderGet(urlPath: string): Promise<{ status: number; headers: Record<string, string | string[]>; body: string }> {
    const reqStream = new PassThrough();
    const req = reqStream as unknown as IncomingMessage;
    (req as any).url = urlPath;
    (req as any).method = 'GET';
    (req as any).headers = { host: 'localhost:4321' };
    (req as any).socket = { encrypted: false, remoteAddress: '127.0.0.1' };
    (req as any).connection = (req as any).socket;
    reqStream.end();

    return new Promise((resolve, reject) => {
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
        resolve({
          status: (res as any).statusCode || statusCode,
          headers: resHeaders,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
      res.on('error', reject);
      handler(req, res, (err) => {
        if (err) reject(err);
      });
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

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-school-a11y-'));
    const dbPath = path.join(tempDir, 'pages.db').replace(/\\/g, '/');
    const databaseUrl = `file:${dbPath}`;

    delete (globalThis as any).__prismaClient;
    process.env.DATABASE_URL = databaseUrl;
    process.env.SESSION_SECRET = 'integration-pages-test-secret-0123456789abcdef0123456789abcdef';
    process.env.ALLOW_INSECURE_LOCAL_HTTP = 'true';
    process.env.ASTRO_NODE_AUTOSTART = 'disabled';
    process.env.PUBLIC_SITE_URL = 'https://sbpublicschool.in';

    execFileSync(
      process.execPath,
      [path.resolve(process.cwd(), 'node_modules/prisma/build/index.js'), 'db', 'push', '--skip-generate'],
      { env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: 'pipe' }
    );

    prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    await prisma.$connect();

    const entryUrl = pathToFileURL(entryPath).href;
    const entryMod = await import(/* @vite-ignore */ entryUrl);
    handler = entryMod.handler;
  }, 45000);

  afterAll(async () => {
    await prisma?.$disconnect();
    delete (globalThis as any).__prismaClient;
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore Windows SQLite lock until process exit
      }
    }
  });

  const PUBLIC_PAGES = [
    '/',
    '/about',
    '/academics',
    '/academics/results-achievements',
    '/facilities',
    '/admissions',
    '/gallery',
    '/contact',
    '/privacy-policy',
  ];

  it('serves every public page with valid landmarks, SEO tags, safe links, and accessible controls', async () => {
    for (const route of PUBLIC_PAGES) {
      const res = await renderGet(route);
      expect(res.status, `Route ${route} should return 200`).toBe(200);
      const html = res.body;

      // Single main landmark, skip link, and single H1
      expect(html).toContain('href="#main-content"');
      expect(html).toContain('<main id="main-content"');
      const h1Matches = html.match(/<h1\b/gi) || [];
      expect(h1Matches.length, `Expected single <h1> on ${route}`).toBe(1);

      // Required head SEO & absolute og:image / canonical URLs
      expect(html).toMatch(/<title>[^<]{5,}<\/title>/i);
      expect(html).toMatch(/<meta\s+name="description"\s+content="[^"]{20,}"/i);
      expect(html).toMatch(/<link\s+rel="canonical"\s+href="https?:\/\//i);
      expect(html).toMatch(/<meta\s+property="og:image"\s+content="https?:\/\//i);

      // Accessible ticker controls & inert closed mobile drawer
      expect(html).toContain('id="tickerToggleBtn"');
      expect(html).toContain('id="mobileDrawer"');
      expect(html).toMatch(/id="mobileDrawer"[^>]*inert/i);

      // No empty href="#" or javascript: links
      expect(html).not.toMatch(/\bhref=(["'])#\1/i);
      expect(html).not.toMatch(/\bhref=(["'])\s*javascript:/i);

      // School is not CBSE-affiliated: zero CBSE or CBSE portal links rendered publicly
      expect(html, `Unexpected CBSE reference on ${route}`).not.toMatch(
        /\bcbse\b|cbse\.gov\.in|cbseacademic\.nic\.in/i
      );

      // Every external target="_blank" anchor enforces noopener noreferrer
      const blankAnchors = html.match(/<a\b[^>]*target=(["'])_blank\1[^>]*>/gi) || [];
      for (const anchor of blankAnchors) {
        expect(anchor, `Missing rel="noopener noreferrer" on ${route}: ${anchor}`).toMatch(
          /rel=(["'])[^"']*noopener[^"']*noreferrer[^"']*\1/i
        );
      }

      // Every image has non-empty alt, width, height
      const imgs = html.match(/<img\b[^>]*>/gi) || [];
      for (const img of imgs) {
        expect(img, `Missing alt on ${route}: ${img}`).toMatch(/\balt=/i);
        expect(img, `Missing width on ${route}: ${img}`).toMatch(/\bwidth=/i);
        expect(img, `Missing height on ${route}: ${img}`).toMatch(/\bheight=/i);
      }

      // Every top-level <section> inside <main> enforces .container width/padding
      const mainMatch = html.match(/<main\b[^>]*id="main-content"[^>]*>([\s\S]*?)<\/main>/i);
      expect(mainMatch, `Missing <main id="main-content"> on ${route}`).toBeTruthy();
      const mainHtml = mainMatch![1];
      let sectionDepth = 0;
      for (const secTag of mainHtml.matchAll(/<(\/?)section\b([^>]*)>/gi)) {
        const isClose = secTag[1] === '/';
        const attrs = secTag[2] || '';
        if (!isClose) {
          if (sectionDepth === 0) {
            const afterOpen = mainHtml
              .slice((secTag.index ?? 0) + secTag[0].length)
              .replace(/^(?:\s|<!--[\s\S]*?-->)+/, '');
            if (/class=(["'])[^"']*\bhero-section\b/i.test(attrs)) {
              expect(afterOpen, `Missing .container in hero section on ${route}`).toMatch(
                /<div\b[^>]*class=(["'])[^"']*\bcontainer\b/i
              );
            } else {
              expect(
                afterOpen,
                `Top-level <section${attrs}> on ${route} must wrap content directly in .container`
              ).toMatch(/^<div\b[^>]*class=(["'])[^"']*\bcontainer\b/i);
            }
          }
          sectionDepth++;
        } else {
          sectionDepth--;
        }
      }
      expect(sectionDepth, `Unbalanced <section> tags on ${route}`).toBe(0);
    }
  });

  it('preserves hash anchors across pages and sets noindex on 404 & redirects cleanly', async () => {
    const academics = await renderGet('/academics');
    expect(academics.body).toContain('id="assessment"');
    expect(academics.body).toContain('id="pre-primary"');
    expect(academics.body).toContain('id="primary"');
    expect(academics.body).toContain('id="middle"');
    expect(academics.body).toMatch(/<section[^>]*id="stages"[^>]*>\s*(?:<!--[\s\S]*?-->\s*)*<div\b[^>]*class="[^"]*\bcontainer\b/i);
    expect(academics.body).not.toContain('id="calendar"');
    expect(academics.body).not.toContain('Subjects Taught Across Stages');

    const facilities = await renderGet('/facilities');
    expect(facilities.body).toContain('id="hostel"');
    expect(facilities.body).toContain('id="transport"');
    expect(facilities.body).toContain('Classes I to VIII');
    expect(facilities.body).toContain('A Comfortable and Supportive Learning Environment');
    expect(facilities.body).toContain('Comfortable Accommodation:');
    expect(facilities.body).toContain('Learning Support:');
    expect(facilities.body).toContain('Personal Development:');
    expect(facilities.body).not.toContain('A Safe, Focused Environment for Rural Scholars');
    expect(facilities.body).not.toContain('Segregated Living Quarters:');
    expect(facilities.body).not.toContain('Structured Daily Hostel Routine');
    expect(facilities.body).not.toContain('Key School Bus Coverage Sectors');
    expect(facilities.body).not.toContain('Comfortable Living Quarters');
    expect(facilities.body).not.toContain('Modern &amp; Inspected Fleet');

    const admissions = await renderGet('/admissions');
    expect(admissions.body).toContain('id="apply"');
    expect(admissions.body).not.toContain('Age Eligibility Criteria');

    const notFound = await renderGet('/this-page-does-not-exist-404');
    expect(notFound.status).toBe(404);
    expect(notFound.body).toContain('content="noindex, nofollow"');

    const hostelRedirect = await renderGet('/hostel');
    expect(hostelRedirect.status).toBe(301);
    expect(hostelRedirect.headers['location']).toBe('/facilities#hostel');

    const transportRedirect = await renderGet('/transport');
    expect(transportRedirect.status).toBe(301);
    expect(transportRedirect.headers['location']).toBe('/facilities#transport');

    const studentLifeRedirect = await renderGet('/student-life');
    expect(studentLifeRedirect.status).toBe(301);
    expect(studentLifeRedirect.headers['location']).toBe('/about');
  });

  it('defines all referenced CSS tokens and meets WCAG 2.2 AA contrast thresholds (>= 4.5:1)', () => {
    const tokensCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
    expect(tokensCss).toContain('--color-text-main');
    expect(tokensCss).toContain('--color-saffron-dark: #C2410C');
    expect(tokensCss).toContain('--color-text-muted: #566376');

    expect(contrastRatio('#FFFFFF', '#C2410C')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#9A3412', '#FFF7ED')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#566376', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#566376', '#F7F5F0')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#202938', '#F7F5F0')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', '#B5122B')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', '#16213E')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps legacy/ backup intact while eliminating duplicate root static HTML copies', () => {
    expect(fs.existsSync(path.resolve(process.cwd(), 'legacy/index.html'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'legacy/css/style.css'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'legacy/js/main.js'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'index.html'))).toBe(false);
    expect(fs.existsSync(path.resolve(process.cwd(), 'logo.png'))).toBe(false);
  });

  it('renders verified school details across public pages', async () => {
    const home = await renderGet('/');
    expect(home.status).toBe(200);
    expect(home.body).toContain('835225');
    expect(home.body).toContain('2016');
    expect(home.body).toContain('Niraj Kumar Singh');
    expect(home.body).toContain('+91 6204458202');
    expect(home.body).toContain('+91 7631085898');
    expect(home.body).toContain('20230509904');
    expect(home.body).toContain('/images/school/principal.webp');

    const disclosureRemoved = await renderGet('/mandatory-disclosure');
    expect(disclosureRemoved.status).toBe(404);

    const facultyRemoved = await renderGet('/about/our-faculty');
    expect(facultyRemoved.status).toBe(404);

    const toppersRemoved = await renderGet('/academics/class-toppers');
    expect(toppersRemoved.status).toBe(404);

    const principalPageRemoved = await renderGet('/about/principal-message');
    expect(principalPageRemoved.status).toBe(404);

    const newsRemoved = await renderGet('/news');
    expect(newsRemoved.status).toBe(404);

    const newsDetailRemoved = await renderGet('/news/sample-notice');
    expect(newsDetailRemoved.status).toBe(404);

    const safeguardingRemoved = await renderGet('/safeguarding');
    expect(safeguardingRemoved.status).toBe(404);

    const accessibilityRemoved = await renderGet('/accessibility');
    expect(accessibilityRemoved.status).toBe(404);

    expect(home.body).toContain('At S.B. Public School, we believe every child has unique potential.');
    expect(home.body).toContain(
      'We are committed to helping our students become knowledgeable, responsible, and compassionate individuals who are prepared to face future challenges and contribute positively to society.'
    );
    expect(home.body).toContain(
      'With the support of our dedicated teachers and parents, we look forward to building a bright future for every child.'
    );
    expect(home.body).not.toContain('Our Academic Achievers');
    expect(home.body).not.toContain('Meet Our Faculty');
    expect(home.body).not.toContain('/about/our-faculty');
    expect(home.body).not.toContain('/academics/class-toppers');
    expect(home.body).not.toContain('/about/principal-message');
    expect(home.body).not.toContain('/news');
    expect(home.body).not.toContain('News &amp; Circulars');
    expect(home.body).not.toContain('/safeguarding');
    expect(home.body).not.toContain('Child Safeguarding Policy');
    expect(home.body).not.toContain('/accessibility');
    expect(home.body).not.toContain('Accessibility Statement');

    const about = await renderGet('/about');
    expect(about.status).toBe(200);
    expect(about.body).toContain('id="general-information"');
    expect(about.body).toContain('General Information');
    expect(about.body).toContain('2016');
    expect(about.body).toContain('20230509904');
    expect(about.body).toContain('Niraj Kumar Singh');
    expect(about.body).toContain('835225');
    expect(about.body).toContain('+91 6204458202');
    expect(about.body).toContain('+91 7631085898');
  });
});
