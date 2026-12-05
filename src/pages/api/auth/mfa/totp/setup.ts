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
import { createTotpSetupChallenge, verifyUserTotpIfEnrolled } from '../../../../../services/mfaService';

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
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many MFA configuration attempts.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaReauthSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Current password is required to configure authenticator MFA.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { id: true, email: true, passwordHash: true, mfaEnabled: true, totpSecretEncrypted: true },
  });
  if (!dbUser) {
    return errorResponse('Account not found.', 404);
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
      details: { operation: 'TOTP_SETUP' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Current password is incorrect.', 403);
  }

  // If TOTP is already enrolled, also verify current TOTP code before rotating secret
  if (dbUser.mfaEnabled && dbUser.totpSecretEncrypted) {
    if (!validated.data.totpCode || !(await verifyUserTotpIfEnrolled(admin.id, validated.data.totpCode))) {
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'MFA_REAUTH_FAILED',
        entity: 'AUTH',
        entityId: admin.id,
        outcome: 'FAILURE',
        severity: 'WARN',
        details: { operation: 'TOTP_ROTATE_MISSING_OTP' },
        ipAddress,
        userAgent,
      });
      return errorResponse('Current 6-digit TOTP code is required before replacing authenticator.', 403);
    }
  }

  const setup = await createTotpSetupChallenge({
    adminUserId: admin.id,
    email: dbUser.email,
    ipAddress,
    userAgent,
  });

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'MFA_TOTP_SETUP_STARTED',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    setupToken: setup.setupToken,
    secretBase32: setup.secretBase32,
    otpauthUri: setup.otpauthUri,
    expiresAt: setup.expiresAt.toISOString(),
  });
};
