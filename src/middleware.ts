/**
 * Astro Global Middleware:
 * - Propagates Cloudflare runtime env (D1 DB binding & secrets) via AsyncLocalStorage
 * - Enforces strict Origin / Referer / Fetch Metadata checks on mutating /api/* routes
 * - Enforces HMAC-signed double-submit X-CSRF-Token validation on auth & admin mutations
 * - Applies strict HTTP security headers, HSTS, COOP, Referrer-Policy, CSP & Cache-Control
 */

import { defineMiddleware } from 'astro:middleware';
import { getCloudflareEnv } from './lib/cfEnv';
import { getClientIp } from './lib/http';
import { getEnvVar, isProductionRuntime, isTestRuntime, runWithRuntimeEnv } from './lib/runtimeEnv';
import { logAuditEvent } from './services/auditService';
import {
  extractCsrfCookie,
  extractSessionCookie,
  getCsrfSubjectForUser,
  parseSessionToken,
  verifyCsrfTokenPair,
} from './services/authService';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const PRE_AUTH_CSRF_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/mfa/verify',
  '/api/auth/passkey/auth-options',
  '/api/auth/passkey/auth-verify',
]);

function getAllowedOrigins(requestUrl: URL): Set<string> {
  const allowed = new Set<string>();
  const isProd = isProductionRuntime();

  const publicSite = getEnvVar('PUBLIC_SITE_URL')?.trim();
  if (publicSite) {
    try {
      allowed.add(new URL(publicSite).origin);
    } catch {
      // ignore invalid URL; startup config validator flags it
    }
  }

  const extraTrusted = getEnvVar('TRUSTED_ORIGINS')?.trim();
  if (extraTrusted) {
    for (const raw of extraTrusted.split(',')) {
      const candidate = raw.trim();
      if (!candidate) continue;
      try {
        allowed.add(new URL(candidate).origin);
      } catch {
        // ignore invalid entry
      }
    }
  }

  // Never derive trusted origins from X-Forwarded-Host.
  // In non-production or when PUBLIC_SITE_URL is unset, permit the request's own origin.
  if (!isProd || allowed.size === 0) {
    allowed.add(requestUrl.origin);
  }

  return allowed;
}

function validateMutationOrigin(request: Request, requestUrl: URL): {
  valid: boolean;
  reason?: string;
} {
  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return { valid: false, reason: `Untrusted Sec-Fetch-Site: ${secFetchSite}` };
  }

  const allowedOrigins = getAllowedOrigins(requestUrl);
  const rawOrigin = request.headers.get('origin');

  if (rawOrigin !== null) {
    const cleanOrigin = rawOrigin.trim();
    if (!cleanOrigin || cleanOrigin === 'null') {
      return { valid: false, reason: 'Null or empty Origin header' };
    }
    if (!allowedOrigins.has(cleanOrigin)) {
      return { valid: false, reason: 'Untrusted Origin header' };
    }
    return { valid: true };
  }

  // Origin absent: accept only when Referer carries a trusted same-origin URL
  const rawReferer = request.headers.get('referer')?.trim();
  if (rawReferer) {
    try {
      const refOrigin = new URL(rawReferer).origin;
      if (allowedOrigins.has(refOrigin)) {
        return { valid: true };
      }
      return { valid: false, reason: 'Untrusted Referer origin' };
    } catch {
      return { valid: false, reason: 'Malformed Referer header' };
    }
  }

  return { valid: false, reason: 'Missing Origin and Referer headers' };
}

function forbiddenJson(error: string, code: string): Response {
  return new Response(JSON.stringify({ success: false, error, code }), {
    status: 403,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const runtimeEnv = getCloudflareEnv();

  return runWithRuntimeEnv(runtimeEnv, async () => {
    const { request, url, clientAddress } = context;
    const method = request.method.toUpperCase();
    const isApi = url.pathname.startsWith('/api/');
    const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
    const userAgent = request.headers.get('user-agent');

    if (isApi && MUTATING_METHODS.has(method)) {
      const originCheck = validateMutationOrigin(request, url);
      if (!originCheck.valid) {
        await logAuditEvent({
          action: 'ORIGIN_REJECTED',
          entity: 'SECURITY',
          outcome: 'BLOCKED',
          severity: 'WARN',
          details: { path: url.pathname, method, reason: originCheck.reason },
          ipAddress,
          userAgent,
        });
        return forbiddenJson('Cross-origin or unverified request origin forbidden.', 'ORIGIN_FORBIDDEN');
      }

      const isAdminMutation = url.pathname.startsWith('/api/admin/');
      const isAuthMutation = url.pathname.startsWith('/api/auth/');

      if (isAdminMutation || isAuthMutation) {
        const sessionToken = extractSessionCookie(request);
        const parsedSession = sessionToken ? parseSessionToken(sessionToken) : null;
        const csrfCookie = extractCsrfCookie(request);
        const csrfHeader = request.headers.get('x-csrf-token');

        if (PRE_AUTH_CSRF_PATHS.has(url.pathname)) {
          // Pre-authentication / login flows accept user-bound token if signed in or 'anon' CSRF token
          const expectedSub = parsedSession ? getCsrfSubjectForUser(parsedSession.userId) : 'anon';
          const csrfOk =
            verifyCsrfTokenPair(csrfCookie, csrfHeader, expectedSub) ||
            verifyCsrfTokenPair(csrfCookie, csrfHeader, 'anon');

          if (!csrfOk) {
            await logAuditEvent({
              adminUserId: parsedSession?.userId ?? null,
              action: 'CSRF_REJECTED',
              entity: 'SECURITY',
              outcome: 'BLOCKED',
              severity: 'WARN',
              details: { path: url.pathname, method, preAuth: true },
              ipAddress,
              userAgent,
            });
            return forbiddenJson('Invalid or missing CSRF security token.', 'CSRF_INVALID');
          }
        } else if (parsedSession || url.pathname === '/api/auth/logout') {
          // Authenticated mutations (and logout) strictly validate signed CSRF double-submit token
          const expectedSub = parsedSession ? getCsrfSubjectForUser(parsedSession.userId) : undefined;
          const csrfOk = parsedSession
            ? verifyCsrfTokenPair(csrfCookie, csrfHeader, expectedSub)
            : verifyCsrfTokenPair(csrfCookie, csrfHeader);

          if (!csrfOk) {
            await logAuditEvent({
              adminUserId: parsedSession?.userId ?? null,
              action: 'CSRF_REJECTED',
              entity: 'SECURITY',
              outcome: 'BLOCKED',
              severity: 'HIGH',
              details: { path: url.pathname, method, preAuth: false },
              ipAddress,
              userAgent,
            });
            return forbiddenJson('Invalid or missing CSRF security token.', 'CSRF_INVALID');
          }
        }
      }
    }

    const response = await next();
    const headers = new Headers(response.headers);

    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set(
      'Referrer-Policy',
      url.pathname.startsWith('/admin/reset-password') || url.pathname.startsWith('/admin/forgot-password')
        ? 'no-referrer'
        : 'strict-origin-when-cross-origin'
    );
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

    if (!headers.has('Content-Security-Policy')) {
      // Astro emits SHA-256 CSP headers during production/integration builds (`astro build`).
      // In Vite dev server (`astro dev`), Astro omits CSP injection and Vite injects inline
      // <style data-vite-dev-id>, React Fast Refresh preamble, and <astro-island> dev scripts.
      const isViteDevFallback = Boolean(import.meta.env?.DEV) && !isProductionRuntime() && !isTestRuntime();
      headers.set(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          isViteDevFallback
            ? "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com"
            : "script-src 'self' https://challenges.cloudflare.com",
          isViteDevFallback
            ? "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"
            : "style-src 'self' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data: https:",
          isViteDevFallback
            ? "connect-src 'self' https://challenges.cloudflare.com ws://localhost:* ws://127.0.0.1:*"
            : "connect-src 'self' https://challenges.cloudflare.com",
          "frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "frame-ancestors 'none'",
        ].join('; ')
      );
    }

    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    const isHttps = url.protocol === 'https:' || (getEnvVar('TRUST_PROXY') === 'true' && forwardedProto === 'https');
    if (isProductionRuntime() && isHttps) {
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (url.pathname.startsWith('/admin') || isApi) {
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      headers.set('Pragma', 'no-cache');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });
});
