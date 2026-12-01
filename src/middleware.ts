/**
 * Astro Global Middleware:
 * - Propagates Cloudflare runtime env (D1 DB binding & secrets) via AsyncLocalStorage
 * - Enforces runtime Origin check on mutating /api/* requests (including application/json)
 * - Enforces HTTP security headers & admin/api no-store caching on all SSR responses
 */

import { defineMiddleware } from 'astro:middleware';
import { runWithRuntimeEnv, getEnvVar, isProductionRuntime } from './lib/runtimeEnv';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isOriginAllowed(origin: string, requestUrl: URL, headers: Headers): boolean {
  const allowedOrigins = new Set<string>([requestUrl.origin]);

  const publicSite = getEnvVar('PUBLIC_SITE_URL')?.trim();
  if (publicSite) {
    try {
      allowedOrigins.add(new URL(publicSite).origin);
    } catch {
      // ignore invalid PUBLIC_SITE_URL
    }
  }

  const forwardedHost = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (forwardedHost && getEnvVar('TRUST_PROXY') === 'true') {
    allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);
  }

  return allowedOrigins.has(origin);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const runtimeEnv = (context.locals as { runtime?: { env?: Record<string, unknown> } })?.runtime
    ?.env;

  return runWithRuntimeEnv(runtimeEnv, async () => {
    const { request, url } = context;

    // Enforce Origin match on mutating API calls whenever Origin is present
    if (url.pathname.startsWith('/api/') && MUTATING_METHODS.has(request.method.toUpperCase())) {
      const origin = request.headers.get('origin');
      if (origin && !isOriginAllowed(origin, url, request.headers)) {
        return new Response(
          JSON.stringify({ success: false, error: 'Cross-origin request forbidden.' }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }
    }

    const response = await next();
    const headers = new Headers(response.headers);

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
      (getEnvVar('TRUST_PROXY') === 'true' && request.headers.get('x-forwarded-proto') === 'https');
    if (isProductionRuntime() && isHttps) {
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
});
