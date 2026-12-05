import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse, parseJsonRequest } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { publicDocumentSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';

const READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
const uuidSchema = z.uuid({ error: 'Valid document UUID is required.' });

export const GET: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...READ_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminRead,
    requireSuperAdminMfa: false,
  });
  if (!access.ok) return access.response;

  try {
    const documents = await prisma.publicDocument.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
    return jsonResponse({ success: true, documents }, 200, access.rateLimitHeaders);
  } catch (err) {
    console.error('[API:admin/documents GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to fetch documents.', 500);
  }
};

export const POST: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...WRITE_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminMutation,
    requireSuperAdminMfa: false,
    deniedMessage: 'Only Administrators can manage mandatory disclosure documents.',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request } = context;

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = publicDocumentSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(
        validation.error.issues[0]?.message || 'Invalid document payload.',
        400
      );
    }

    const { id, title, category, fileUrl, documentNumber, issuingAuthority, isVerified, isPublished } =
      validation.data;

    if (id) {
      const updated = await prisma.publicDocument.update({
        where: { id },
        data: {
          title,
          category,
          fileUrl,
          documentNumber: documentNumber || null,
          issuingAuthority: issuingAuthority || null,
          isVerified,
          isPublished,
        },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'UPDATE',
        entity: 'DOCUMENT',
        entityId: updated.id,
        details: `Updated public document "${updated.title}" (published=${updated.isPublished})`,
        ipAddress,
        request,
      });
      return jsonResponse({ success: true, document: updated }, 200);
    }

    const created = await prisma.publicDocument.create({
      data: {
        title,
        category,
        fileUrl,
        documentNumber: documentNumber || null,
        issuingAuthority: issuingAuthority || null,
        isVerified,
        isPublished,
      },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'DOCUMENT',
      entityId: created.id,
      details: `Created public document "${created.title}" (published=${created.isPublished})`,
      ipAddress,
      request,
    });

    return jsonResponse({ success: true, document: created }, 201);
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Document not found.', 404);
    }
    console.error('[API:admin/documents POST Error]', err);
    return errorResponse('Failed to save public document.', 500);
  }
};

export const PUT: APIRoute = async (context) => POST(context);

export const DELETE: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...WRITE_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminMutation,
    requireSuperAdminMfa: false,
    deniedMessage: 'Only Administrators can delete mandatory disclosure documents.',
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
      return errorResponse(idCheck.error.issues[0]?.message || 'Invalid document ID.', 400);
    }

    const deleted = await prisma.publicDocument.delete({
      where: { id: idCheck.data },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'DELETE',
      entity: 'DOCUMENT',
      entityId: deleted.id,
      details: `Deleted public document "${deleted.title}"`,
      ipAddress,
      request,
    });

    return jsonResponse({ success: true, deletedId: deleted.id });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Document not found.', 404);
    }
    console.error('[API:admin/documents DELETE Error]', err);
    return errorResponse('Failed to delete public document.', 500);
  }
};
