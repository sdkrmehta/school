import type { APIRoute } from 'astro';
import { z } from 'zod';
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

export const DELETE: APIRoute = async ({ params, request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminSensitive, `pkdel:${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many passkey changes.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const idCheck = z.uuid().safeParse(params.id);
  if (!idCheck.success) {
    return errorResponse('Invalid passkey identifier.', 400);
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = mfaReauthSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Current password is required to remove a passkey.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: {
      id: true,
      role: true,
      passwordHash: true,
      totpSecretEncrypted: true,
      passkeys: { select: { id: true } },
    },
  });

  if (!dbUser || !(await verifyPassword(validated.data.currentPassword, dbUser.passwordHash))) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_REAUTH_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { operation: 'PASSKEY_DELETE' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Current password is incorrect.', 403);
  }

  const owned = dbUser.passkeys.find((pk) => pk.id === idCheck.data);
  if (!owned) {
    return errorResponse('Passkey not found.', 404);
  }

  const remainingPasskeysCount = dbUser.passkeys.length - 1;
  const stillHasTotp = Boolean(dbUser.totpSecretEncrypted);

  if (dbUser.role === 'SUPER_ADMIN' && remainingPasskeysCount === 0 && !stillHasTotp) {
    return errorResponse(
      'Cannot remove your last MFA factor as a Super Admin. Enroll TOTP or another passkey first.',
      403
    );
  }

  await prisma.$transaction([
    prisma.passkeyCredential.delete({ where: { id: owned.id } }),
    ...(!stillHasTotp && remainingPasskeysCount === 0
      ? [
          prisma.adminUser.update({
            where: { id: admin.id },
            data: { mfaEnabled: false, mfaDisabledAt: new Date() },
          }),
          prisma.mfaRecoveryCode.deleteMany({ where: { adminUserId: admin.id } }),
        ]
      : []),
  ]);

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'PASSKEY_REMOVED',
    entity: 'AUTH',
    entityId: owned.id,
    outcome: 'SUCCESS',
    severity: 'HIGH',
    ipAddress,
    userAgent,
  });

  return jsonResponse({
    success: true,
    mfaEnabled: stillHasTotp || remainingPasskeysCount > 0,
  });
};
