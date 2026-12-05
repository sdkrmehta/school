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
import { resetPasswordSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import {
  consumePasswordResetToken,
  hashPassword,
  revokeAllAdminSessions,
  serializeLogoutCookies,
} from '../../../services/authService';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.passwordResetConfirm, ipAddress);
  if (!limit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/reset-password' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      limit.unavailable ? 'Security service unavailable.' : 'Too many password reset attempts.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = resetPasswordSchema.safeParse(parsed.data);
  if (!validated.success) {
    const flat = z.flattenError(validated.error);
    const firstMsg = Object.values(flat.fieldErrors).flat()[0] || 'Invalid reset request.';
    return errorResponse(firstMsg, 400);
  }

  const consumed = await consumePasswordResetToken(validated.data.token);
  if (!consumed) {
    await logAuditEvent({
      action: 'PASSWORD_RESET_FAILED',
      entity: 'AUTH',
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { reason: 'INVALID_OR_EXPIRED_TOKEN' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Invalid, expired, or already used password reset token.', 400);
  }

  const newHash = await hashPassword(validated.data.newPassword);
  const now = new Date();

  await prisma.adminUser.update({
    where: { id: consumed.adminUserId },
    data: {
      passwordHash: newHash,
      tokenVersion: { increment: 1 },
      passwordChangedAt: now,
      passwordRehashedAt: now,
    },
  });

  await Promise.all([
    revokeAllAdminSessions(consumed.adminUserId),
    prisma.mfaChallenge.updateMany({
      where: { adminUserId: consumed.adminUserId, consumedAt: null },
      data: { consumedAt: now },
    }),
  ]);

  await logAuditEvent({
    adminUserId: consumed.adminUserId,
    action: 'PASSWORD_RESET_COMPLETED',
    entity: 'AUTH',
    entityId: consumed.adminUserId,
    outcome: 'SUCCESS',
    severity: 'HIGH',
    details: { allSessionsRevoked: true },
    ipAddress,
    userAgent,
  });

  return jsonWithCookies(
    {
      success: true,
      message: 'Password has been reset and all existing sessions were revoked. You may now sign in.',
    },
    200,
    serializeLogoutCookies(),
    createRateLimitHeaders(limit)
  );
};
