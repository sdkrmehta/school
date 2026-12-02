import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import {
  getAuthenticatedAdmin,
  hasRequiredRole,
  hashPassword,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { adminUserCreateSchema, adminUserUpdateSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const GET: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN'])) {
    return errorResponse('Only Super Administrators can manage admin users.', 403);
  }

  try {
    const users = await prisma.adminUser.findMany({
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return jsonResponse({ success: true, data: users });
  } catch (err) {
    console.error('[API:admin/users GET Error]', err);
    return errorResponse('Failed to load admin users.', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN'])) {
    return errorResponse('Only Super Administrators can create admin users.', 403);
  }

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = adminUserCreateSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid user payload.', 400);
    }

    const { email, fullName, role, password } = validation.data;
    const passwordHash = await hashPassword(password);

    const created = await prisma.adminUser.create({
      data: {
        email,
        fullName,
        role,
        passwordHash,
        isActive: true,
      },
      select: SAFE_USER_SELECT,
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'USER',
      entityId: created.id,
      details: `Created admin user (${created.role})`,
      request,
    });

    return jsonResponse({ success: true, user: created }, 201);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return errorResponse('An admin account with this email already exists.', 409);
    }
    console.error('[API:admin/users POST Error]', err);
    return errorResponse('Failed to create admin user.', 500);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN'])) {
    return errorResponse('Only Super Administrators can update admin users.', 403);
  }

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = adminUserUpdateSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid update payload.', 400);
    }

    const { id, role, isActive, fullName } = validation.data;

    const target = await prisma.adminUser.findUnique({
      where: { id },
      select: { id: true, role: true, isActive: true },
    });
    if (!target) {
      return errorResponse('Admin user not found.', 404);
    }

    if (id === admin.id) {
      if (isActive === false || (role !== undefined && role !== admin.role)) {
        return errorResponse('You cannot deactivate or demote your own Super Admin account.', 400);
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
      (isActive === false && target.isActive) || (role !== undefined && role !== target.role);

    // Use Prisma's batch transaction API because Cloudflare D1 does not support interactive transactions.
    const [updated] = await prisma.$transaction([
      prisma.adminUser.update({
        where: { id },
        data: {
          ...(role !== undefined ? { role } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(fullName !== undefined ? { fullName } : {}),
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: SAFE_USER_SELECT,
      }),
      ...(shouldRevokeSessions
        ? [
            prisma.adminSession.updateMany({
              where: { adminUserId: id, revokedAt: null },
              data: { revokedAt: new Date() },
            }),
          ]
        : []),
    ]);

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'UPDATE',
      entity: 'USER',
      entityId: updated.id,
      details: `Updated user (role=${updated.role}, isActive=${updated.isActive})`,
      request,
    });

    return jsonResponse({ success: true, user: updated });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Admin user not found.', 404);
    }
    console.error('[API:admin/users PATCH Error]', err);
    return errorResponse('Failed to update admin user.', 500);
  }
};
