import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import {
  getAuthenticatedAdmin,
  verifyPassword,
  hashPassword,
  createSessionToken,
  createAdminSession,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { changePasswordSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) {
    return errorResponse('Authentication required.', 401);
  }

  try {
    const parsed = await parseJsonRequest(request, 8 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = changePasswordSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid password payload.', 400);
    }

    const { currentPassword, newPassword } = validation.data;
    if (currentPassword === newPassword) {
      return errorResponse('New password must be different from your current password.', 400);
    }

    const userRecord = await prisma.adminUser.findUnique({
      where: { id: admin.id },
      select: { id: true, email: true, passwordHash: true, isActive: true, tokenVersion: true },
    });

    if (!userRecord || !userRecord.isActive) {
      return errorResponse('Account not active.', 401);
    }

    const validCurrent = await verifyPassword(currentPassword, userRecord.passwordHash);
    if (!validCurrent) {
      return errorResponse('Current password is incorrect.', 401);
    }

    const nextHash = await hashPassword(newPassword);

    // Use Prisma's batch transaction API because Cloudflare D1 does not support interactive transactions.
    const [updatedUser] = await prisma.$transaction([
      prisma.adminUser.update({
        where: { id: userRecord.id },
        data: {
          passwordHash: nextHash,
          tokenVersion: { increment: 1 },
        },
        select: { id: true, email: true, tokenVersion: true },
      }),
      prisma.adminSession.updateMany({
        where: { adminUserId: userRecord.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    const newSessionToken = createSessionToken(
      updatedUser.id,
      updatedUser.email,
      updatedUser.tokenVersion
    );
    await createAdminSession(
      updatedUser.id,
      newSessionToken,
      Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
      request
    );

    cookies.set(SESSION_COOKIE_NAME, newSessionToken, getSessionCookieOptions());

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'UPDATE',
      entity: 'USER',
      entityId: admin.id,
      details: 'Password changed and all previous sessions revoked',
      request,
    });

    return jsonResponse({
      success: true,
      message: 'Password updated successfully. All other active sessions have been signed out.',
    });
  } catch (err) {
    console.error('[API:auth/change-password Error]', err);
    return errorResponse('Unable to update password.', 500);
  }
};
