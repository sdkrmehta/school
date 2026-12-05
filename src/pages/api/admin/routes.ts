import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse, parseJsonRequest } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { busRouteSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { encryptRouteSensitiveFields, formatRouteSensitiveFields } from '../../../services/piiService';

const READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
const uuidSchema = z.uuid({ error: 'Valid bus route UUID is required.' });

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...READ_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminRead,
    requireSuperAdminMfa: false,
  });
  if (!access.ok) return access.response;

  try {
    const rawRoutes = await prisma.busRoute.findMany({
      orderBy: { routeNumber: 'asc' },
      include: {
        stops: { orderBy: { stopOrder: 'asc' } },
      },
    });
    const routes = await Promise.all(
      rawRoutes.map((route) => formatRouteSensitiveFields(route, access.admin.role === 'STAFF'))
    );
    return jsonResponse({ success: true, routes }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/routes GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load bus routes.', 500);
  }
};

export const POST: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...WRITE_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminMutation,
    requireSuperAdminMfa: false,
    deniedMessage: 'Only Administrators can create or modify transport routes.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request } = context;

  try {
    const parsed = await parseJsonRequest(request, 32 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = busRouteSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(
        validation.error.issues[0]?.message || 'Invalid bus route payload.',
        400
      );
    }

    const { id, stops, ...routeData } = validation.data;
    const normalizedStops = stops?.map((s, idx) => ({
      stopName: s.stopName,
      pickupTime: s.pickupTime || null,
      dropTime: s.dropTime || null,
      stopOrder: s.stopOrder ?? idx,
      monthlyFee: s.monthlyFee || null,
      landmark: s.landmark || null,
    }));

    const encryptedFields = await encryptRouteSensitiveFields({
      driverPhone: routeData.driverPhone || null,
    });

    const baseData = {
      routeNumber: routeData.routeNumber,
      routeName: routeData.routeName,
      description: routeData.description || null,
      driverName: routeData.driverName || null,
      driverPhone: encryptedFields.driverPhone,
      vehicleNumber: routeData.vehicleNumber || null,
      capacity: routeData.capacity,
      morningStartTime: routeData.morningStartTime || null,
      eveningDropTime: routeData.eveningDropTime || null,
      isActive: routeData.isActive,
    };

    if (id) {
      const updated = await prisma.busRoute.update({
        where: { id },
        data: {
          ...baseData,
          ...(normalizedStops !== undefined
            ? {
                stops: {
                  deleteMany: {},
                  create: normalizedStops,
                },
              }
            : {}),
        },
        include: {
          stops: { orderBy: { stopOrder: 'asc' } },
        },
      });

      await logAuditEvent({
        adminUserId: admin.id,
        action: 'UPDATE',
        entity: 'ROUTE',
        entityId: updated.id,
        outcome: 'SUCCESS',
        severity: 'INFO',
        details: { routeNumber: updated.routeNumber },
        ipAddress,
        userAgent: request.headers.get('user-agent'),
      });

      const formatted = await formatRouteSensitiveFields(updated, false);
      return jsonResponse({ success: true, route: formatted }, 200, access.rateLimitHeaders);
    }

    const created = await prisma.busRoute.create({
      data: {
        ...baseData,
        ...(normalizedStops && normalizedStops.length > 0
          ? { stops: { create: normalizedStops } }
          : {}),
      },
      include: {
        stops: { orderBy: { stopOrder: 'asc' } },
      },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'ROUTE',
      entityId: created.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { routeNumber: created.routeNumber },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });

    const formatted = await formatRouteSensitiveFields(created, false);
    return jsonResponse({ success: true, route: formatted }, 201, access.rateLimitHeaders);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return errorResponse('A bus route with this route number already exists.', 409);
    }
    if (err?.code === 'P2025') {
      return errorResponse('Bus route not found.', 404);
    }
    console.error('[API:admin/routes POST Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to save bus route.', 500);
  }
};

export const PUT: APIRoute = async (context) => POST(context);

export const DELETE: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...WRITE_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminMutation,
    requireSuperAdminMfa: false,
    deniedMessage: 'Only Administrators can delete transport routes.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request, url } = context;

  try {
    let rawId = url.searchParams.get('id');
    if (!rawId) {
      const parsed = await parseJsonRequest<{ id?: unknown }>(request, 4 * 1024);
      if (!parsed.ok) return parsed.response;
      rawId = typeof parsed.data.id === 'string' ? parsed.data.id : null;
    }

    const idCheck = uuidSchema.safeParse(rawId);
    if (!idCheck.success) {
      return errorResponse(idCheck.error.issues[0]?.message || 'Invalid bus route ID.', 400);
    }

    const deleted = await prisma.busRoute.delete({
      where: { id: idCheck.data },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'DELETE',
      entity: 'ROUTE',
      entityId: deleted.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { routeNumber: deleted.routeNumber },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });

    return jsonResponse({ success: true, deletedId: deleted.id }, 200, access.rateLimitHeaders);
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Bus route not found.', 404);
    }
    console.error('[API:admin/routes DELETE Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to delete bus route.', 500);
  }
};
