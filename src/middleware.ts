/**
 * Astro Global Middleware:
 * - Enforces HTTP security headers on all SSR responses
 * - Disables caching on /admin and /api routes
 * - Enforces Origin check on mutating /api/* requests (including application/json)
 */

import { defineMiddleware } from 'astro:middleware';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isOriginAllowed(origin: string, requestUrl: URL, headers: Headers): boolean {
  const allowedOrigins = new Set<string>([requestUrl.origin]);

  const publicSite = process.env.PUBLIC_SITE_URL?.trim();
  if (publicSite) {
    try {
      allowedOrigins.add(new URL(publicSite).origin);
    } catch {
      // ignore invalid PUBLIC_SITE_URL
    }
  }

  const forwardedHost = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (forwardedHost && process.env.TRUST_PROXY === 'true') {
    allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);
  }

  return allowedOrigins.has(origin);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url } = context;

  // Enforce Origin match on mutating API calls whenever Origin is present (closes JSON CSRF gap)
  if (url.pathname.startsWith('/api/') && MUTATING_METHODS.has(request.method.toUpperCase())) {
    const origin = request.headers.get('origin');
    if (origin && !isOriginAllowed(origin, url, request.headers)) {
      return new Response(JSON.stringify({ success: false, error: 'Cross-origin request forbidden.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const response = await next();
  const headers = new Headers(response.headers);

  // Security headers
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https:",
      "connect-src 'self' https://challenges.cloudflare.com",
      "frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );

  const isHttps =
    url.protocol === 'https:' ||
    (process.env.TRUST_PROXY === 'true' && request.headers.get('x-forwarded-proto') === 'https');
  if (process.env.NODE_ENV === 'production' && isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/')) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('Pragma', 'no-cache');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
