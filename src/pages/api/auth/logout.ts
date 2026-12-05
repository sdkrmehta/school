import type { APIRoute } from 'astro';
import { getClientIp, jsonWithCookies } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { logAuditEvent } from '../../../services/auditService';
import {
  extractSessionCookie,
  getAuthenticatedAdmin,
  revokeSessionToken,
  serializeLogoutCookies,
} from '../../../services/authService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authSession, ipAddress);
  if (!limit.allowed) {
    return jsonWithCookies(
      { error: 'Rate limit exceeded.' },
      limit.unavailable ? 503 : 429,
      [],
      createRateLimitHeaders(limit)
    );
  }

  const admin = await getAuthenticatedAdmin(cookies || request);
  const token = extractSessionCookie(cookies || request);

  if (token) {
    await revokeSessionToken(token);
  }

  if (admin) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'LOGOUT',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });
  }

  return jsonWithCookies({ success: true }, 200, serializeLogoutCookies());
};
