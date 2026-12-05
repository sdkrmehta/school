import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import type { APIRoute } from 'astro';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../lib/rateLimit';
import { passkeyRegisterVerifySchema } from '../../../../lib/validation';
import { logAuditEvent } from '../../../../services/auditService';
import {
  extractSessionCookie,
  getAuthenticatedAdmin,
  upgradeSessionMfaLevel,
} from '../../../../services/authService';
import { getRemainingRecoveryCodeCount, rotateRecoveryCodes } from '../../../../services/mfaService';
import { finishPasskeyRegistration } from '../../../../services/webauthnService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminSensitive, `pkver:${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many passkey verification requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 32 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = passkeyRegisterVerifySchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Invalid passkey registration payload.', 400);
  }

  const result = await finishPasskeyRegistration({
    adminUserId: admin.id,
    challengeToken: validated.data.challengeToken,
    friendlyName: validated.data.friendlyName,
    response: validated.data.response as unknown as RegistrationResponseJSON,
    request,
  });

  if (!result.success) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'PASSKEY_REGISTER_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      ipAddress,
      userAgent,
    });
    return errorResponse(result.error || 'Passkey registration failed.', 400);
  }

  const currentToken = extractSessionCookie(cookies || request);
  if (currentToken) {
    await upgradeSessionMfaLevel(currentToken, 'PASSKEY');
  }

  // Ensure account has recovery codes if this was their very first MFA factor
  let recoveryCodes: string[] | undefined;
  const remaining = await getRemainingRecoveryCodeCount(admin.id);
  if (remaining === 0) {
    recoveryCodes = await rotateRecoveryCodes(admin.id);
  }

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'PASSKEY_REGISTERED',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { friendlyName: validated.data.friendlyName },
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    mfaEnabled: true,
    ...(recoveryCodes ? { recoveryCodes } : {}),
    message: recoveryCodes
      ? 'Passkey registered and emergency recovery codes generated. Save recovery codes securely.'
      : 'Passkey registered successfully.',
  });
};
