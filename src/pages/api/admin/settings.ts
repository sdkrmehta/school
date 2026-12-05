import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse, parseJsonRequest } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { schoolSettingsSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { getSchoolSettings } from '../../../services/settingsService';

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN', 'ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminRead,
    requireSuperAdminMfa: true,
    deniedMessage: 'Insufficient permissions to view school settings.',
  });
  if (!access.ok) return access.response;

  try {
    const settings = await getSchoolSettings();
    return jsonResponse({ success: true, settings }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/settings GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load school settings.', 500);
  }
};

export const PUT: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN', 'ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Insufficient permissions to modify school settings.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request } = context;

  try {
    const parsed = await parseJsonRequest(request, 24 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = schoolSettingsSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(
        validation.error.issues[0]?.message || 'Invalid school settings payload.',
        400
      );
    }

    const updated = await prisma.schoolSettings.upsert({
      where: { id: 'settings-singleton' },
      update: validation.data,
      create: {
        id: 'settings-singleton',
        ...validation.data,
      },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'UPDATE',
      entity: 'SETTINGS',
      entityId: updated.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: 'Updated global school profile and contact settings',
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });

    const effective = await getSchoolSettings();
    return jsonResponse({ success: true, settings: effective }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/settings PUT Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to save school settings.', 500);
  }
};
