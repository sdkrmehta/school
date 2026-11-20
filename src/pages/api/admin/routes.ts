import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { busRouteSchema } from '../../../lib/validation';

export const GET: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const routes = await prisma.busRoute.findMany({
      include: { stops: { orderBy: { stopOrder: 'asc' } } },
      orderBy: { routeNumber: 'asc' },
    });
    return new Response(JSON.stringify({ success: true, data: routes }));
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to fetch routes' }), { status: 500 });
  }
};

export const POST: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = await request.json();
    const parseResult = busRouteSchema.safeParse(body);

    if (!parseResult.success) {
      return new Response(JSON.stringify({ error: parseResult.error.errors.map(e => e.message).join(', ') }), {
        status: 400,
      });
    }

    const { routeNumber, routeName, description, driverName, driverPhone, vehicleNumber, capacity, morningStartTime, eveningDropTime, isActive, stops } = parseResult.data;

    // Check if route exists to update or create
    const existing = await prisma.busRoute.findUnique({ where: { routeNumber } });

    let route;
    if (existing) {
      route = await prisma.busRoute.update({
        where: { routeNumber },
        data: {
          routeName,
          description,
          driverName,
          driverPhone,
          vehicleNumber,
          capacity,
          morningStartTime,
          eveningDropTime,
          isActive,
        },
      });
    } else {
      route = await prisma.busRoute.create({
        data: {
          routeNumber,
          routeName,
          description,
          driverName,
          driverPhone,
          vehicleNumber,
          capacity,
          morningStartTime,
          eveningDropTime,
          isActive,
        },
      });
    }

    // Replace stops if provided
    if (stops && stops.length > 0) {
      await prisma.busStop.deleteMany({ where: { routeId: route.id } });
      await prisma.busStop.createMany({
        data: stops.map((s, idx) => ({
          routeId: route.id,
          stopName: s.stopName,
          pickupTime: s.pickupTime,
          dropTime: s.dropTime,
          stopOrder: s.stopOrder || idx + 1,
          monthlyFee: s.monthlyFee,
          landmark: s.landmark,
        })),
      });
    }

    await logAuditEvent({
      adminUserId: admin.id,
      action: existing ? 'UPDATE' : 'CREATE',
      entity: 'ROUTE',
      entityId: route.id,
      details: `Saved bus route ${routeNumber} - ${routeName}`,
      request,
    });

    return new Response(JSON.stringify({ success: true, data: route }));
  } catch (err: any) {
    console.error('[API:admin/routes POST Error]', err);
    return new Response(JSON.stringify({ error: 'Failed to save route' }), { status: 500 });
  }
};

export const DELETE: APIRoute = async ({ request, url }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const id = url.searchParams.get('id');
  if (!id) return new Response(JSON.stringify({ error: 'Missing route ID' }), { status: 400 });

  try {
    await prisma.busRoute.delete({ where: { id } });
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'DELETE',
      entity: 'ROUTE',
      entityId: id,
      details: `Deleted bus route ID: ${id}`,
      request,
    });
    return new Response(JSON.stringify({ success: true }));
  } catch {
    return new Response(JSON.stringify({ error: 'Delete failed' }), { status: 500 });
  }
};
