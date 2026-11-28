import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { publicDocumentSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

const READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
const uuidSchema = z.string().uuid({ message: 'Valid document UUID is required.' });

export const GET: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, READ_ROLES)) {
    return errorResponse('Insufficient permissions.', 403);
  }

  try {
    const documents = await prisma.publicDocument.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
    return jsonResponse({ success: true, documents });
  } catch (err) {
    console.error('[API:admin/documents GET Error]', err);
    return errorResponse('Failed to fetch documents.', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can manage mandatory disclosure documents.', 403);
  }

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

export const DELETE: APIRoute = async ({ request, cookies, url }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can delete mandatory disclosure documents.', 403);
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
