import type { APIRoute } from 'astro';
import prisma from '../../../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../../lib/rateLimit';
import { mfaReauthSchema } from '../../../../../lib/validation';
import { logAuditEvent } from '../../../../../services/auditService';
import { getAuthenticatedAdmin, verifyPassword } from '../../../../../services/authService';
import { rotateRecoveryCodes, verifyUserTotpIfEnrolled } from '../../../../../services/mfaService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminSensitive, `${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many recovery code rotation requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaReauthSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Current password is required to rotate MFA recovery codes.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    include: { _count: { select: { passkeys: true } } },
  });
  if (!dbUser || (!dbUser.mfaEnabled && (dbUser._count?.passkeys ?? 0) === 0)) {
    return errorResponse('Enable MFA before generating recovery codes.', 400);
  }

  const pwdValid = await verifyPassword(validated.data.currentPassword, dbUser.passwordHash);
  if (!pwdValid) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_REAUTH_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { operation: 'ROTATE_RECOVERY_CODES' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Current password is incorrect.', 403);
  }

  if (dbUser.totpSecretEncrypted) {
    if (!validated.data.totpCode || !(await verifyUserTotpIfEnrolled(admin.id, validated.data.totpCode))) {
      return errorResponse('Valid 6-digit TOTP code is required before rotating recovery codes.', 403);
    }
  }

  const recoveryCodes = await rotateRecoveryCodes(admin.id);

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'MFA_RECOVERY_CODES_ROTATED',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { issuedCount: recoveryCodes.length },
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    recoveryCodes,
    message: 'Previous recovery codes invalidated. Store these new recovery codes securely.',
  });
};
