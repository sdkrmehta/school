/**
 * S.B. PUBLIC SCHOOL — Security & Compliance Audit Log Service
 */

import prisma from '../db/prisma';

export interface AuditLogParams {
  adminUserId?: string | null;
  action: 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | 'DELETE' | 'EXPORT' | 'STATUS_CHANGE';
  entity: 'ENQUIRY' | 'ROUTE' | 'NEWS' | 'NOTICE' | 'EVENT' | 'DOCUMENT' | 'SETTINGS' | 'USER';
  entityId?: string | null;
  details?: string | null;
  request?: Request | null;
}

export async function logAuditEvent(params: AuditLogParams) {
  try {
    let ipAddress: string | null = null;
    let userAgent: string | null = null;

    if (params.request) {
      ipAddress =
        params.request.headers.get('x-forwarded-for') ||
        params.request.headers.get('x-real-ip') ||
        '127.0.0.1';
      userAgent = params.request.headers.get('user-agent');
    }

    await prisma.auditLog.create({
      data: {
        adminUserId: params.adminUserId || null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId || null,
        details: params.details || null,
        ipAddress: ipAddress ? ipAddress.split(',')[0].trim() : null,
        userAgent: userAgent ? userAgent.slice(0, 255) : null,
      },
    });
  } catch (err) {
    // Non-blocking: audit log failure should not break user transaction
    console.error('[AuditService:logAuditEvent Error]', err);
  }
}
