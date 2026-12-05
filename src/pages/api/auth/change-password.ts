import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import {
  errorResponse,
  getClientIp,
  jsonWithCookies,
  parseJsonRequest,
} from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { changePasswordSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import {
  getAuthenticatedAdmin,
  hashPassword,
  revokeAllAdminSessions,
  serializeLogoutCookies,
  verifyPassword,
} from '../../../services/authService';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.passwordChange, `${admin.id}:${ipAddress}`);
  if (!limit.allowed) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/change-password' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many password change attempts. Please wait.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = changePasswordSchema.safeParse(parsed.data);
  if (!validated.success) {
    const flat = z.flattenError(validated.error);
    const firstMsg = Object.values(flat.fieldErrors).flat()[0] || 'Invalid password input.';
    return errorResponse(firstMsg, 400);
  }

  const { currentPassword, newPassword } = validated.data;

  if (currentPassword === newPassword) {
    return errorResponse('New password must be different from the current password.', 400);
  }

  const dbUser = await prisma.adminUser.findUnique({ where: { id: admin.id } });
  if (!dbUser || !dbUser.isActive) {
    return errorResponse('Account not found or disabled.', 404);
  }

  const currentValid = await verifyPassword(currentPassword, dbUser.passwordHash);
  if (!currentValid) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'PASSWORD_CHANGE_FAILED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { reason: 'INVALID_CURRENT_PASSWORD' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Current password is incorrect.', 400);
  }

  const newHash = await hashPassword(newPassword);
  const now = new Date();

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: {
      passwordHash: newHash,
      tokenVersion: { increment: 1 },
      passwordChangedAt: now,
      passwordRehashedAt: now,
    },
  });

  // Revoke ALL active sessions across all devices following password change
  await revokeAllAdminSessions(admin.id);

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'PASSWORD_CHANGE',
    entity: 'AUTH',
    entityId: admin.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { allSessionsRevoked: true },
    ipAddress,
    userAgent,
  });

  return jsonWithCookies(
    {
      success: true,
      reauthRequired: true,
      message: 'Password changed and all active sessions revoked. Please sign in with your new password.',
    },
    200,
    serializeLogoutCookies(),
    createRateLimitHeaders(limit)
  );
};
