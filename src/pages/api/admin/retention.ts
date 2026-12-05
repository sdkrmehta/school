import type { APIRoute } from 'astro';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { logAuditEvent } from '../../../services/auditService';
import {
  getRetentionDaysForForm,
  PRIVACY_NOTICE_VERSION,
  purgeExpiredData,
} from '../../../services/retentionService';

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN', 'ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Administrators can inspect retention policy settings.',
  });
  if (!access.ok) return access.response;

  return jsonResponse(
    {
      success: true,
      policy: {
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        admissionRetentionDays: getRetentionDaysForForm('ADMISSION'),
        contactRetentionDays: getRetentionDaysForForm('CONTACT'),
        facilityRetentionDays: getRetentionDaysForForm('HOSTEL'),
      },
    },
    200,
    access.rateLimitHeaders
  );
};

export const POST: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Super Administrators can trigger manual retention purge.',
  });
  if (!access.ok) return access.response;

  try {
    const summary = await purgeExpiredData();

    await logAuditEvent({
      adminUserId: access.admin.id,
      action: 'DATA_RETENTION_PURGE',
      entity: 'CONSENT',
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: summary as unknown as Record<string, unknown>,
      ipAddress: access.ipAddress,
      userAgent: context.request.headers.get('user-agent'),
    });

    return jsonResponse({ success: true, summary }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/retention POST Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Retention cleanup failed.', 500);
  }
};
