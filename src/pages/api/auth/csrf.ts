import type { APIRoute } from 'astro';
import { getClientIp, jsonWithCookies } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import {
  createCsrfToken,
  getAuthenticatedAdmin,
  getCsrfSubjectForUser,
  serializeCsrfCookie,
} from '../../../services/authService';

export const GET: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authSession, ipAddress);
  if (!limit.allowed) {
    return jsonWithCookies(
      { error: 'Too many security token requests. Please try again later.' },
      limit.unavailable ? 503 : 429,
      [],
      createRateLimitHeaders(limit)
    );
  }

  const admin = await getAuthenticatedAdmin(cookies || request);
  const subject = admin ? getCsrfSubjectForUser(admin.id) : 'anon';
  const csrfToken = createCsrfToken(subject);

  return jsonWithCookies(
    {
      csrfToken,
      authenticated: Boolean(admin),
    },
    200,
    [serializeCsrfCookie(csrfToken)],
    createRateLimitHeaders(limit)
  );
};
