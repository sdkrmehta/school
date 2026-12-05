import type { APIRoute } from 'astro';
import { errorResponse, getClientIp, jsonWithCookies } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { logAuditEvent } from '../../../services/auditService';
import {
  extractSessionCookie,
  refreshAdminSession,
  serializeCsrfCookie,
  serializeSessionCookie,
} from '../../../services/authService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authSession, ipAddress);
  if (!limit.allowed) {
    return errorResponse(
      'Too many session refresh requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const currentToken = extractSessionCookie(cookies || request);
  if (!currentToken) {
    return errorResponse('Authentication required.', 401);
  }

  const refreshed = await refreshAdminSession(currentToken, request);
  if (!refreshed) {
    return errorResponse('Session is invalid or expired.', 401);
  }

  await logAuditEvent({
    adminUserId: refreshed.admin.id,
    action: 'SESSION_REFRESHED',
    entity: 'AUTH',
    entityId: refreshed.admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    ipAddress,
    userAgent: request.headers.get('user-agent'),
  });

  return jsonWithCookies(
    {
      success: true,
      csrfToken: refreshed.csrfToken,
      user: {
        id: refreshed.admin.id,
        email: refreshed.admin.email,
        fullName: refreshed.admin.fullName,
        role: refreshed.admin.role,
        mfaEnabled: refreshed.admin.mfaEnabled,
        authLevel: refreshed.admin.authLevel,
        mfaEnrollmentRequired: refreshed.admin.mfaEnrollmentRequired,
      },
    },
    200,
    [serializeSessionCookie(refreshed.token), serializeCsrfCookie(refreshed.csrfToken)],
    createRateLimitHeaders(limit)
  );
};
