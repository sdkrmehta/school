import type { APIRoute } from 'astro';
import prisma from '../../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../lib/rateLimit';
import { mfaReauthSchema } from '../../../../lib/validation';
import { logAuditEvent } from '../../../../services/auditService';
import { getAuthenticatedAdmin, verifyPassword } from '../../../../services/authService';
import { verifyUserTotpIfEnrolled } from '../../../../services/mfaService';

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
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many MFA deactivation requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  // Prevent unauthorized MFA deactivation for Super Admin accounts
  if (admin.role === 'SUPER_ADMIN') {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_DISABLE_DENIED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'DENIED',
      severity: 'HIGH',
      details: { reason: 'SUPER_ADMIN_MFA_MANDATORY' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      'Super Admin accounts require active multi-factor authentication and cannot disable MFA.',
      403
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaReauthSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Current password is required to change MFA settings.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    include: { _count: { select: { passkeys: true } } },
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
      details: { operation: 'MFA_DISABLE' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Current password is incorrect.', 403);
  }

  if (dbUser.totpSecretEncrypted) {
    if (!validated.data.totpCode || !(await verifyUserTotpIfEnrolled(admin.id, validated.data.totpCode))) {
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'MFA_REAUTH_FAILED',
        entity: 'AUTH',
        entityId: admin.id,
        outcome: 'FAILURE',
        severity: 'WARN',
        details: { operation: 'MFA_DISABLE_BAD_TOTP' },
        ipAddress,
        userAgent,
      });
      return errorResponse('Valid 6-digit TOTP code is required before disabling TOTP MFA.', 403);
    }
  }

  const stillHasPasskeys = (dbUser._count?.passkeys ?? 0) > 0;
  const now = new Date();

  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        totpSecretEncrypted: null,
        totpEnrolledAt: null,
        totpLastUsedStep: null,
        mfaEnabled: stillHasPasskeys,
        ...(stillHasPasskeys ? {} : { mfaDisabledAt: now }),
      },
    }),
    prisma.mfaRecoveryCode.deleteMany({ where: { adminUserId: admin.id } }),
  ]);

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'MFA_TOTP_DISABLED',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'HIGH',
    details: { remainingPasskeys: dbUser._count?.passkeys ?? 0 },
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    mfaEnabled: stillHasPasskeys,
    message: stillHasPasskeys
      ? 'TOTP authenticator removed. Passkey MFA remains active.'
      : 'TOTP MFA has been disabled for your account.',
  });
};
