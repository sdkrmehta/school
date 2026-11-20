import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin } from '../../../services/authService';

export const GET: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  try {
    const docs = await prisma.publicDocument.findMany({ orderBy: { category: 'asc' } });
    return new Response(JSON.stringify({ success: true, data: docs }));
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to fetch documents' }), { status: 500 });
  }
};

export const POST: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });

  try {
    const body = await request.json();
    const { id, title, category, documentNumber, issuingAuthority, isVerified, isPublished, fileUrl } = body;

    if (!title || !category) {
      return new Response(JSON.stringify({ error: 'Title and category required' }), { status: 400 });
    }

    let doc;
    if (id) {
      doc = await prisma.publicDocument.update({
        where: { id },
        data: { title, category, documentNumber, issuingAuthority, isVerified, isPublished, fileUrl },
      });
    } else {
      doc = await prisma.publicDocument.create({
        data: { title, category, documentNumber, issuingAuthority, isVerified, isPublished, fileUrl },
      });
    }

    return new Response(JSON.stringify({ success: true, data: doc }));
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Save failed' }), { status: 500 });
  }
};
