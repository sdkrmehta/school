import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Super Administrators can view audit logs.',
  });
  if (!access.ok) return access.response;

  const { url } = context;

  try {
    const pageRaw = Number(url.searchParams.get('page') || '1');
    const pageSizeRaw = Number(url.searchParams.get('pageSize') || '25');
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const pageSize =
      Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(100, Math.floor(pageSizeRaw)) : 25;

    const entity = url.searchParams.get('entity')?.trim().slice(0, 40) || undefined;
    const action = url.searchParams.get('action')?.trim().slice(0, 60) || undefined;
    const severity = url.searchParams.get('severity')?.trim().slice(0, 20) || undefined;

    const where = {
      ...(entity ? { entity } : {}),
      ...(action ? { action } : {}),
      ...(severity ? { severity } : {}),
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

    return jsonResponse(
      {
        success: true,
        data: logs,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      },
      200,
      access.rateLimitHeaders
    );
  } catch (err) {
    console.error('[API:admin/audit-logs GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load audit logs.', 500);
  }
};
