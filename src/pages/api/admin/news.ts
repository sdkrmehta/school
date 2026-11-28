import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { newsPostSchema, noticeSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

const READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;
const deleteQuerySchema = z.object({
  id: z.string().uuid({ message: 'Valid item UUID is required.' }),
  type: z.enum(['news', 'notice']).default('news'),
});

export const GET: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, READ_ROLES)) {
    return errorResponse('Insufficient permissions.', 403);
  }

  try {
    const [newsPosts, notices] = await Promise.all([
      prisma.newsPost.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      prisma.notice.findMany({ orderBy: { publishedAt: 'desc' }, take: 100 }),
    ]);
    return jsonResponse({ success: true, news: newsPosts, notices });
  } catch (err) {
    console.error('[API:admin/news GET Error]', err);
    return errorResponse('Failed to fetch news and notices.', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can publish or edit news and notices.', 403);
  }

  try {
    const parsed = await parseJsonRequest<Record<string, unknown>>(request, 64 * 1024);
    if (!parsed.ok) return parsed.response;

    if (parsed.data.type === 'notice') {
      const validation = noticeSchema.safeParse(parsed.data);
      if (!validation.success) {
        return errorResponse(
          validation.error.issues[0]?.message || 'Invalid notice payload.',
          400
        );
      }

      const d = validation.data;
      const expiresAtDate =
        d.expiresAt && typeof d.expiresAt === 'string' && d.expiresAt.trim() !== ''
          ? new Date(d.expiresAt)
          : null;

      if (d.id) {
        const updated = await prisma.notice.update({
          where: { id: d.id },
          data: {
            title: d.title,
            slug: d.slug,
            circularNumber: d.circularNumber || null,
            targetAudience: d.targetAudience,
            category: d.category,
            fileUrl: d.fileUrl,
            isImportant: d.isImportant,
            isPublished: d.isPublished,
            expiresAt: expiresAtDate,
          },
        });

        await logAuditEvent({
          adminUserId: admin.id,
          action: 'UPDATE',
          entity: 'NOTICE',
          entityId: updated.id,
          details: `Updated notice "${updated.title}" (published=${updated.isPublished})`,
          request,
        });

        return jsonResponse({ success: true, notice: updated }, 200);
      }

      const created = await prisma.notice.create({
        data: {
          title: d.title,
          slug: d.slug,
          circularNumber: d.circularNumber || null,
          targetAudience: d.targetAudience,
          category: d.category,
          fileUrl: d.fileUrl,
          isImportant: d.isImportant,
          isPublished: d.isPublished,
          publishedAt: new Date(),
          expiresAt: expiresAtDate,
        },
      });

      await logAuditEvent({
        adminUserId: admin.id,
        action: 'CREATE',
        entity: 'NOTICE',
        entityId: created.id,
        details: `Created notice "${created.title}" (published=${created.isPublished})`,
        request,
      });

      return jsonResponse({ success: true, notice: created }, 201);
    }

    const validation = newsPostSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(
        validation.error.issues[0]?.message || 'Invalid news post payload.',
        400
      );
    }

    const d = validation.data;

    if (d.id) {
      const existing = await prisma.newsPost.findUnique({
        where: { id: d.id },
        select: { id: true, publishedAt: true },
      });
      if (!existing) {
        return errorResponse('News post not found.', 404);
      }

      const updated = await prisma.newsPost.update({
        where: { id: d.id },
        data: {
          title: d.title,
          slug: d.slug,
          summary: d.summary,
          content: d.content,
          category: d.category,
          featuredImage: d.featuredImage,
          author: d.author,
          isPublished: d.isPublished,
          publishedAt: d.isPublished ? existing.publishedAt || new Date() : existing.publishedAt,
        },
      });

      await logAuditEvent({
        adminUserId: admin.id,
        action: 'UPDATE',
        entity: 'NEWS',
        entityId: updated.id,
        details: `Updated news post "${updated.title}" (published=${updated.isPublished})`,
        request,
      });

      return jsonResponse({ success: true, post: updated }, 200);
    }

    const created = await prisma.newsPost.create({
      data: {
        title: d.title,
        slug: d.slug,
        summary: d.summary,
        content: d.content,
        category: d.category,
        featuredImage: d.featuredImage,
        author: d.author,
        isPublished: d.isPublished,
        publishedAt: d.isPublished ? new Date() : null,
      },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'CREATE',
      entity: 'NEWS',
      entityId: created.id,
      details: `Created news post "${created.title}" (published=${created.isPublished})`,
      request,
    });

    return jsonResponse({ success: true, post: created }, 201);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return errorResponse('An entry with this slug already exists.', 409);
    }
    if (err?.code === 'P2025') {
      return errorResponse('Requested entry was not found.', 404);
    }
    console.error('[API:admin/news POST Error]', err);
    return errorResponse('Failed to save news or notice entry.', 500);
  }
};

export const PUT: APIRoute = async (context) => POST(context);

export const DELETE: APIRoute = async ({ request, cookies, url }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, WRITE_ROLES)) {
    return errorResponse('Only Administrators can delete news and notices.', 403);
  }

  try {
    let rawId = url.searchParams.get('id');
    let rawType = url.searchParams.get('type') || undefined;

    if (!rawId) {
      const parsed = await parseJsonRequest<{ id?: unknown; type?: unknown }>(request, 4 * 1024);
      if (!parsed.ok) return parsed.response;
      rawId = typeof parsed.data.id === 'string' ? parsed.data.id : null;
      if (typeof parsed.data.type === 'string') rawType = parsed.data.type;
    }

    const validated = deleteQuerySchema.safeParse({ id: rawId, type: rawType || 'news' });
    if (!validated.success) {
      return errorResponse(validated.error.issues[0]?.message || 'Invalid delete request.', 400);
    }

    const { id, type } = validated.data;

    if (type === 'notice') {
      const deleted = await prisma.notice.delete({ where: { id } });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'DELETE',
        entity: 'NOTICE',
        entityId: deleted.id,
        details: `Deleted notice "${deleted.title}"`,
        request,
      });
      return jsonResponse({ success: true, deletedId: deleted.id });
    }

    const deleted = await prisma.newsPost.delete({ where: { id } });
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'DELETE',
      entity: 'NEWS',
      entityId: deleted.id,
      details: `Deleted news post "${deleted.title}"`,
      request,
    });
    return jsonResponse({ success: true, deletedId: deleted.id });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Requested entry was not found.', 404);
    }
    console.error('[API:admin/news DELETE Error]', err);
    return errorResponse('Failed to delete entry.', 500);
  }
};
