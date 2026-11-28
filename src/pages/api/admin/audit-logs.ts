import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { jsonResponse, errorResponse } from '../../../lib/http';

export const GET: APIRoute = async ({ request, cookies, url }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN'])) {
    return errorResponse('Only Super Administrators can view audit logs.', 403);
  }

  try {
    const pageRaw = Number(url.searchParams.get('page') || '1');
    const pageSizeRaw = Number(url.searchParams.get('pageSize') || '25');
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const pageSize =
      Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(100, Math.floor(pageSizeRaw)) : 25;

    const entity = url.searchParams.get('entity')?.trim() || undefined;
    const action = url.searchParams.get('action')?.trim() || undefined;

    const where = {
      ...(entity ? { entity } : {}),
      ...(action ? { action } : {}),
    };

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          adminUser: {
            select: {
              email: true,
              fullName: true,
              role: true,
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return jsonResponse({
      success: true,
      data: logs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    console.error('[API:admin/audit-logs GET Error]', err);
    return errorResponse('Failed to load audit logs.', 500);
  }
};
