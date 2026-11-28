import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { getSchoolSettings } from '../../../services/settingsService';
import { logAuditEvent } from '../../../services/auditService';
import { schoolSettingsSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

export const GET: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN', 'ADMIN'])) {
    return errorResponse('Insufficient permissions to view school settings.', 403);
  }

  try {
    const settings = await getSchoolSettings();
    return jsonResponse({ success: true, settings });
  } catch (err) {
    console.error('[API:admin/settings GET Error]', err);
    return errorResponse('Failed to load school settings.', 500);
  }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ['SUPER_ADMIN', 'ADMIN'])) {
    return errorResponse('Insufficient permissions to modify school settings.', 403);
  }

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
      details: 'Updated global school profile and contact settings',
      request,
    });

    const effective = await getSchoolSettings();
    return jsonResponse({ success: true, settings: effective });
  } catch (err) {
    console.error('[API:admin/settings PUT Error]', err);
    return errorResponse('Failed to save school settings.', 500);
  }
};
