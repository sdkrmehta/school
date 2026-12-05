import type { APIRoute } from 'astro';
import prisma from '../../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../lib/rateLimit';
import { passkeyRegisterOptionsSchema } from '../../../../lib/validation';
import { logAuditEvent } from '../../../../services/auditService';
import { getAuthenticatedAdmin, verifyPassword } from '../../../../services/authService';
import { startPasskeyRegistration } from '../../../../services/webauthnService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminSensitive, `pkreg:${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many passkey requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = passkeyRegisterOptionsSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Current password is required before registering a passkey.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { passwordHash: true, email: true, fullName: true },
  });
  if (!dbUser || !(await verifyPassword(validated.data.currentPassword, dbUser.passwordHash))) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_REAUTH_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { operation: 'PASSKEY_REGISTER' },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });
    return errorResponse('Current password is incorrect.', 403);
  }

  const registration = await startPasskeyRegistration({
    adminUserId: admin.id,
    email: dbUser.email,
    fullName: dbUser.fullName,
    request,
    ipAddress,
  });

  return jsonResponse({
    success: true,
    options: registration.options,
    challengeToken: registration.challengeToken,
  });
};
