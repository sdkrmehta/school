import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import type { APIRoute } from 'astro';
import prisma from '../../../../db/prisma';
import {
  errorResponse,
  getClientIp,
  jsonWithCookies,
  parseJsonRequest,
} from '../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../lib/rateLimit';
import { passkeyAuthVerifySchema } from '../../../../lib/validation';
import { logAuditEvent } from '../../../../services/auditService';
import {
  createAdminSession,
  createCsrfToken,
  createSessionToken,
  getCsrfSubjectForUser,
  parseSessionToken,
  serializeCsrfCookie,
  serializeSessionCookie,
} from '../../../../services/authService';
import { finishPasskeyAuthentication } from '../../../../services/webauthnService';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authPasskey, `ver:${ipAddress}`);
  if (!limit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/passkey/auth-verify' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many passkey verification attempts.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 32 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = passkeyAuthVerifySchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Invalid passkey verification payload.', 400);
  }

  const authResult = await finishPasskeyAuthentication({
    challengeToken: validated.data.challengeToken,
    response: validated.data.response as unknown as AuthenticationResponseJSON,
    request,
  });

  if (!authResult.success) {
    await logAuditEvent({
      action: 'LOGIN_PASSKEY_FAILED',
      entity: 'AUTH',
      outcome: 'FAILURE',
      severity: 'WARN',
      ipAddress,
      userAgent,
    });
    return errorResponse(authResult.error, 401);
  }

  const { user } = authResult;
  const sessionToken = createSessionToken(user.id, user.email, user.tokenVersion);
  const parsedToken = parseSessionToken(sessionToken);
  const expiresAtMs = parsedToken?.expiresAt ?? Date.now() + 12 * 60 * 60 * 1000;

  await createAdminSession(user.id, sessionToken, expiresAtMs, request, {
    authLevel: 'PASSKEY',
    mfaVerifiedAt: new Date(),
  });

  await prisma.adminUser.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  const csrfToken = createCsrfToken(getCsrfSubjectForUser(user.id));

  await logAuditEvent({
    adminUserId: user.id,
    action: 'LOGIN_PASSKEY_VERIFIED',
    entity: 'AUTH',
    entityId: user.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { role: user.role },
    ipAddress,
    userAgent,
  });

  return jsonWithCookies(
    {
      success: true,
      csrfToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        mfaEnabled: true,
        authLevel: 'PASSKEY',
      },
    },
    200,
    [serializeSessionCookie(sessionToken), serializeCsrfCookie(csrfToken)]
  );
};
