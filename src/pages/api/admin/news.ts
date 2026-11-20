import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';

export const GET: APIRoute = async ({ request, url }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  const type = url.searchParams.get('type') || 'news';

  try {
    if (type === 'notice') {
      const notices = await prisma.notice.findMany({ orderBy: { publishedAt: 'desc' } });
      return new Response(JSON.stringify({ success: true, data: notices }));
    }

    const news = await prisma.newsPost.findMany({ orderBy: { createdAt: 'desc' } });
    return new Response(JSON.stringify({ success: true, data: news }));
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to fetch' }), { status: 500 });
  }
};

export const POST: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  try {
    const body = await request.json();
    const { type, title, slug, summary, content, category, isPublished, isImportant, circularNumber } = body;

    if (!title || !slug) {
      return new Response(JSON.stringify({ error: 'Title and slug are required.' }), { status: 400 });
    }

    if (type === 'notice') {
      const notice = await prisma.notice.upsert({
        where: { slug },
        update: { title, circularNumber, category: category || 'ACADEMIC', isImportant: !!isImportant, isPublished: !!isPublished },
        create: { title, slug, circularNumber, category: category || 'ACADEMIC', isImportant: !!isImportant, isPublished: !!isPublished },
      });
      return new Response(JSON.stringify({ success: true, data: notice }));
    }

    const post = await prisma.newsPost.upsert({
      where: { slug },
      update: { title, summary: summary || '', content: content || '', category: category || 'GENERAL', isPublished: !!isPublished },
      create: { title, slug, summary: summary || '', content: content || '', category: category || 'GENERAL', isPublished: !!isPublished, publishedAt: new Date() },
    });

    await logAuditEvent({
      adminUserId: admin.id,
      action: 'UPDATE',
      entity: 'NEWS',
      entityId: post.id,
      details: `Saved news post: ${title}`,
      request,
    });

    return new Response(JSON.stringify({ success: true, data: post }));
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Operation failed' }), { status: 500 });
  }
};

export const DELETE: APIRoute = async ({ request, url }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  const id = url.searchParams.get('id');
  const type = url.searchParams.get('type') || 'news';
  if (!id) return new Response(JSON.stringify({ error: 'Missing ID' }), { status: 400 });

  try {
    if (type === 'notice') {
      await prisma.notice.delete({ where: { id } });
    } else {
      await prisma.newsPost.delete({ where: { id } });
    }
    return new Response(JSON.stringify({ success: true }));
  } catch {
    return new Response(JSON.stringify({ error: 'Delete failed' }), { status: 500 });
  }
};
