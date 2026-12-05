import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { logAuditEvent } from '../../../services/auditService';

/**
 * Restricted Consent Record inspection (SUPER_ADMIN & ADMIN only with MFA enforced for SUPER_ADMIN).
 * Never exposes raw IP or full email/phone PII; only consent proof metadata & withdrawal status.
 */
export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: ['SUPER_ADMIN', 'ADMIN'],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only authorized Administrators can view consent records.',
  });
  if (!access.ok) return access.response;

  const { url } = context;
  const formType = url.searchParams.get('formType')?.trim().toUpperCase();
  const pageRaw = Number(url.searchParams.get('page') || '1');
  const pageSizeRaw = Number(url.searchParams.get('pageSize') || '25');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(100, Math.floor(pageSizeRaw)) : 25;

  try {
    const where =
      formType && ['ADMISSION', 'CONTACT', 'HOSTEL', 'TRANSPORT'].includes(formType)
        ? { formType }
        : {};

    const [records, total] = await Promise.all([
      prisma.consentRecord.findMany({
        where,
        orderBy: { consentedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          formType: true,
          entityType: true,
          entityId: true,
          noticeVersion: true,
          purposeSummary: true,
          consentGiven: true,
          guardianConfirmed: true,
          consentedAt: true,
          withdrawnAt: true,
          withdrawnReason: true,
          retentionExpiresAt: true,
        },
      }),
      prisma.consentRecord.count({ where }),
    ]);

    await logAuditEvent({
      adminUserId: access.admin.id,
      action: 'CONSENT_LOG_VIEWED',
      entity: 'CONSENT',
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { page, count: records.length, formType: formType || 'ALL' },
      ipAddress: access.ipAddress,
      userAgent: context.request.headers.get('user-agent'),
    });

    return jsonResponse(
      {
        success: true,
        records,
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
    console.error('[API:admin/consents GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load consent records.', 500);
  }
};
