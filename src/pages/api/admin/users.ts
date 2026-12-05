import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse, parseJsonRequest } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { adminUserCreateSchema, adminUserUpdateSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { hashPassword, verifyPassword } from '../../../services/authService';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  mfaEnabled: true,
  totpEnrolledAt: true,
  passwordChangedAt: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { passkeys: true } },
} as const;

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Super Administrators can manage admin users.',
  });
  if (!access.ok) return access.response;

  try {
    const users = await prisma.adminUser.findMany({
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return jsonResponse({ success: true, data: users }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/users GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load admin users.', 500);
  }
};

export const POST: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Super Administrators can create admin users.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request } = context;

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = adminUserCreateSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid user payload.', 400);
    }

    const { email, fullName, role, password, currentPassword } = validation.data;

    if (role === 'SUPER_ADMIN') {
      if (!currentPassword) {
        return errorResponse(
          'Reauthentication (currentPassword) is required to create a Super Admin account.',
          403
        );
      }
      const actor = await prisma.adminUser.findUnique({
        where: { id: admin.id },
        select: { passwordHash: true },
      });
      if (!actor || !(await verifyPassword(currentPassword, actor.passwordHash))) {
        return errorResponse('Reauthentication password is incorrect.', 403);
      }
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();

    const created = await prisma.adminUser.create({
      data: {
        email,
        fullName,
        role,
        passwordHash,
        isActive: true,
        passwordChangedAt: now,
        passwordRehashedAt: now,
      },
      select: SAFE_USER_SELECT,
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'USER',
      entityId: created.id,
      outcome: 'SUCCESS',
      severity: role === 'SUPER_ADMIN' ? 'HIGH' : 'INFO',
      details: { role: created.role },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });

    return jsonResponse({ success: true, user: created }, 201, access.rateLimitHeaders);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return errorResponse('An admin account with this email already exists.', 409);
    }
    console.error('[API:admin/users POST Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to create admin user.', 500);
  }
};

export const PATCH: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Super Administrators can update admin users.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request } = context;

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = adminUserUpdateSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid update payload.', 400);
    }

    const { id, role, isActive, fullName, resetMfa, currentPassword } = validation.data;

    const target = await prisma.adminUser.findUnique({
      where: { id },
      select: { id: true, role: true, isActive: true, mfaEnabled: true },
    });
    if (!target) {
      return errorResponse('Admin user not found.', 404);
    }

    if (id === admin.id) {
      if (isActive === false || (role !== undefined && role !== admin.role)) {
        return errorResponse('You cannot deactivate or demote your own Super Admin account.', 400);
      }
      if (resetMfa) {
        return errorResponse('You cannot reset your own Super Admin MFA from user management.', 403);
      }
    }

    const requiresReauth =
      Boolean(resetMfa) || (role !== undefined && role !== target.role && role === 'SUPER_ADMIN');
    if (requiresReauth) {
      if (!currentPassword) {
        return errorResponse(
          'Reauthentication (currentPassword) is required for MFA recovery resets or Super Admin promotion.',
          403
        );
      }
      const actor = await prisma.adminUser.findUnique({
        where: { id: admin.id },
        select: { passwordHash: true },
      });
      if (!actor || !(await verifyPassword(currentPassword, actor.passwordHash))) {
        await logAuditEvent({
          adminUserId: admin.id,
          action: 'MFA_REAUTH_FAILED',
          entity: 'USER',
          entityId: id,
          outcome: 'FAILURE',
          severity: 'HIGH',
          details: { resetMfa: Boolean(resetMfa), targetRole: role },
          ipAddress,
          userAgent: request.headers.get('user-agent'),
        });
        return errorResponse('Reauthentication password is incorrect.', 403);
      }
    }

    const removingSuperAdmin =
      target.role === 'SUPER_ADMIN' &&
      target.isActive &&
      (isActive === false || (role !== undefined && role !== 'SUPER_ADMIN'));

    if (removingSuperAdmin) {
      const activeSuperAdmins = await prisma.adminUser.count({
        where: { role: 'SUPER_ADMIN', isActive: true },
      });
      if (activeSuperAdmins <= 1) {
        return errorResponse('At least one active Super Admin account must remain.', 400);
      }
    }

    const shouldRevokeSessions =
      Boolean(resetMfa) ||
      (isActive === false && target.isActive) ||
      (role !== undefined && role !== target.role);

    const now = new Date();
    const [updated] = await prisma.$transaction([
      prisma.adminUser.update({
        where: { id },
        data: {
          ...(role !== undefined ? { role } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(fullName !== undefined ? { fullName } : {}),
          ...(resetMfa
            ? {
                mfaEnabled: false,
                totpSecretEncrypted: null,
                totpEnrolledAt: null,
                totpLastUsedStep: null,
                mfaDisabledAt: now,
              }
            : {}),
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: SAFE_USER_SELECT,
      }),
      ...(resetMfa
        ? [
            prisma.mfaRecoveryCode.deleteMany({ where: { adminUserId: id } }),
            prisma.passkeyCredential.deleteMany({ where: { adminUserId: id } }),
            prisma.mfaChallenge.deleteMany({ where: { adminUserId: id } }),
          ]
        : []),
      ...(shouldRevokeSessions
        ? [
            prisma.adminSession.updateMany({
              where: { adminUserId: id, revokedAt: null },
              data: { revokedAt: now },
            }),
          ]
        : []),
    ]);

    if (role !== undefined && role !== target.role) {
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'ROLE_CHANGE',
        entity: 'USER',
        entityId: updated.id,
        outcome: 'SUCCESS',
        severity: 'HIGH',
        details: { previousRole: target.role, newRole: updated.role },
        ipAddress,
        userAgent: request.headers.get('user-agent'),
      });
    }

    if (resetMfa) {
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'ADMIN_MFA_RESET',
        entity: 'USER',
        entityId: updated.id,
        outcome: 'SUCCESS',
        severity: 'HIGH',
        details: { sessionsRevoked: true },
        ipAddress,
        userAgent: request.headers.get('user-agent'),
      });
    }

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'UPDATE',
      entity: 'USER',
      entityId: updated.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { role: updated.role, isActive: updated.isActive },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });

    return jsonResponse({ success: true, user: updated }, 200, access.rateLimitHeaders);
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Admin user not found.', 404);
    }
    console.error('[API:admin/users PATCH Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to update admin user.', 500);
  }
};
