import type { APIRoute } from 'astro';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../../lib/rateLimit';
import { mfaTotpConfirmSchema } from '../../../../../lib/validation';
import { logAuditEvent } from '../../../../../services/auditService';
import {
  extractSessionCookie,
  getAuthenticatedAdmin,
  upgradeSessionMfaLevel,
} from '../../../../../services/authService';
import { confirmTotpEnrollment } from '../../../../../services/mfaService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.mfaVerify, `confirm:${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many TOTP confirmation attempts.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaTotpConfirmSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Valid setup token and 6-digit authenticator code are required.', 400);
  }

  const result = await confirmTotpEnrollment({
    adminUserId: admin.id,
    setupToken: validated.data.setupToken,
    code: validated.data.code,
  });

  if (!result.success) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_TOTP_ENROLL_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      ipAddress,
      userAgent,
    });
    return errorResponse(result.error || 'TOTP enrollment confirmation failed.', 400);
  }

  const currentToken = extractSessionCookie(cookies || request);
  if (currentToken) {
    await upgradeSessionMfaLevel(currentToken, 'MFA');
  }

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'MFA_TOTP_ENROLLED',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { recoveryCodesIssued: result.recoveryCodes?.length ?? 0 },
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    mfaEnabled: true,
    recoveryCodes: result.recoveryCodes,
    message:
      'Authenticator MFA enabled. Save these single-use recovery codes securely — they will not be shown again.',
  });
};
