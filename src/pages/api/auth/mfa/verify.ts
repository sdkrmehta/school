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
  resetRateLimit,
} from '../../../../lib/rateLimit';
import { mfaVerifySchema } from '../../../../lib/validation';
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
import { sha256Hex } from '../../../../services/cryptoService';
import { verifyLoginMfaChallenge } from '../../../../services/mfaService';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaVerifySchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Valid MFA challenge token and code are required.', 400);
  }

  const challengeDigest = await sha256Hex(validated.data.challengeToken);
  const ipLimit = await checkProfileRateLimit(
    RATE_LIMIT_PROFILES.mfaVerify,
    `ip:${ipAddress}:${challengeDigest.slice(0, 16)}`
  );
  if (!ipLimit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/mfa/verify' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      ipLimit.unavailable ? 'Security rate limiter unavailable.' : 'Too many MFA verification attempts.',
      ipLimit.unavailable ? 503 : 429,
      createRateLimitHeaders(ipLimit)
    );
  }

  const result = await verifyLoginMfaChallenge({
    challengeToken: validated.data.challengeToken,
    code: validated.data.code,
    method: validated.data.method,
  });

  if (!result.success) {
    await logAuditEvent({
      adminUserId: result.adminUserId ?? null,
      action: 'MFA_VERIFY_FAILED',
      entity: 'AUTH',
      outcome: result.locked ? 'BLOCKED' : 'FAILURE',
      severity: result.locked ? 'HIGH' : 'WARN',
      details: { method: validated.data.method, locked: Boolean(result.locked) },
      ipAddress,
      userAgent,
    });
    return errorResponse(result.error, result.locked ? 429 : 401);
  }

  const { user, recoveryCodeUsed, remainingRecoveryCodes } = result;
  const sessionToken = createSessionToken(user.id, user.email, user.tokenVersion);
  const parsedToken = parseSessionToken(sessionToken);
  const expiresAtMs = parsedToken?.expiresAt ?? Date.now() + 12 * 60 * 60 * 1000;

  await createAdminSession(user.id, sessionToken, expiresAtMs, request, {
    authLevel: 'MFA',
    mfaVerifiedAt: new Date(),
  });

  await prisma.adminUser.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  await resetRateLimit(`${RATE_LIMIT_PROFILES.mfaVerify.name}:ip:${ipAddress}:${challengeDigest.slice(0, 16)}`);

  const csrfToken = createCsrfToken(getCsrfSubjectForUser(user.id));

  await logAuditEvent({
    adminUserId: user.id,
    action: recoveryCodeUsed ? 'LOGIN_MFA_RECOVERY_USED' : 'LOGIN_MFA_VERIFIED',
    entity: 'AUTH',
    entityId: user.id,
    outcome: 'SUCCESS',
    severity: recoveryCodeUsed ? 'WARN' : 'INFO',
    details: {
      method: validated.data.method,
      ...(recoveryCodeUsed ? { remainingRecoveryCodes } : {}),
    },
    ipAddress,
    userAgent,
  });

  return jsonWithCookies(
    {
      success: true,
      csrfToken,
      recoveryCodeUsed,
      ...(recoveryCodeUsed ? { remainingRecoveryCodes } : {}),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        mfaEnabled: true,
        authLevel: 'MFA',
      },
    },
    200,
    [serializeSessionCookie(sessionToken), serializeCsrfCookie(csrfToken)]
  );
};
