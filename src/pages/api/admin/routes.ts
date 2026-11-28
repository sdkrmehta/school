import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { busRouteSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

const READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
const uuidSchema = z.string().uuid({ message: 'Valid bus route UUID is required.' });

export const GET: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, READ_ROLES)) {
    return errorResponse('Insufficient permissions.', 403);
  }

  try {
    const routes = await prisma.busRoute.findMany({
      orderBy: { routeNumber: 'asc' },
      include: {
        stops: { orderBy: { stopOrder: 'asc' } },
      },
    });
    return jsonResponse({ success: true, routes });
  } catch (err) {
    console.error('[API:admin/routes GET Error]', err);
    return errorResponse('Failed to load bus routes.', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can create or modify transport routes.', 403);
  }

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

    const baseData = {
      routeNumber: routeData.routeNumber,
      routeName: routeData.routeName,
      description: routeData.description || null,
      driverName: routeData.driverName || null,
      driverPhone: routeData.driverPhone || null,
      vehicleNumber: routeData.vehicleNumber || null,
      capacity: routeData.capacity,
      morningStartTime: routeData.morningStartTime || null,
      eveningDropTime: routeData.eveningDropTime || null,
      isActive: routeData.isActive,
    };

    if (id) {
      const updated = await prisma.$transaction(async (tx) => {
        return tx.busRoute.update({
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
      });

      await logAuditEvent({
        adminUserId: admin.id,
        action: 'UPDATE',
        entity: 'ROUTE',
        entityId: updated.id,
        details: `Updated bus route ${updated.routeNumber} (${updated.routeName})`,
        request,
      });

      return jsonResponse({ success: true, route: updated }, 200);
    }

    const created = await prisma.$transaction(async (tx) => {
      return tx.busRoute.create({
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
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'ROUTE',
      entityId: created.id,
      details: `Created bus route ${created.routeNumber} (${created.routeName})`,
      request,
    });

    return jsonResponse({ success: true, route: created }, 201);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return errorResponse('A bus route with this route number already exists.', 409);
    }
    if (err?.code === 'P2025') {
      return errorResponse('Bus route not found.', 404);
    }
    console.error('[API:admin/routes POST Error]', err);
    return errorResponse('Failed to save bus route.', 500);
  }
};

export const PUT: APIRoute = async (context) => POST(context);

export const DELETE: APIRoute = async ({ request, cookies, url }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can delete transport routes.', 403);
  }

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
      details: `Deleted bus route ${deleted.routeNumber} (${deleted.routeName})`,
      request,
    });

    return jsonResponse({ success: true, deletedId: deleted.id });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Bus route not found.', 404);
    }
    console.error('[API:admin/routes DELETE Error]', err);
    return errorResponse('Failed to delete bus route.', 500);
  }
};
