import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';

export const GET: APIRoute = async ({ request, url }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const type = url.searchParams.get('type') || 'admission';
  const statusFilter = url.searchParams.get('status');

  try {
    if (type === 'admission') {
      const where: any = {};
      if (statusFilter && statusFilter !== 'ALL') where.status = statusFilter;
      const enquiries = await prisma.admissionEnquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return new Response(JSON.stringify({ success: true, data: enquiries }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (type === 'contact') {
      const where: any = {};
      if (statusFilter && statusFilter !== 'ALL') where.status = statusFilter;
      const messages = await prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return new Response(JSON.stringify({ success: true, data: messages }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (type === 'facility') {
      const facilityType = url.searchParams.get('facilityType');
      const where: any = {};
      if (facilityType) where.facilityType = facilityType;
      if (statusFilter && statusFilter !== 'ALL') where.status = statusFilter;
      const facilityEnquiries = await prisma.facilityEnquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return new Response(JSON.stringify({ success: true, data: facilityEnquiries }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid enquiry type' }), { status: 400 });
  } catch (err: any) {
    console.error('[API:admin/enquiries Error]', err);
    return new Response(JSON.stringify({ error: 'Failed to fetch enquiries' }), { status: 500 });
  }
};

export const PATCH: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, type, status, notes } = body;

    if (!id || !type || !status) {
      return new Response(JSON.stringify({ error: 'Missing required update fields' }), { status: 400 });
    }

    if (type === 'admission') {
      const updated = await prisma.admissionEnquiry.update({
        where: { id },
        data: { status, notes },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'STATUS_CHANGE',
        entity: 'ENQUIRY',
        entityId: id,
        details: `Updated admission enquiry status to ${status}`,
        request,
      });
      return new Response(JSON.stringify({ success: true, data: updated }));
    }

    if (type === 'contact') {
      const updated = await prisma.contactMessage.update({
        where: { id },
        data: { status, replyNotes: notes },
      });
      return new Response(JSON.stringify({ success: true, data: updated }));
    }

    if (type === 'facility') {
      const updated = await prisma.facilityEnquiry.update({
        where: { id },
        data: { status },
      });
      return new Response(JSON.stringify({ success: true, data: updated }));
    }

    return new Response(JSON.stringify({ error: 'Unknown enquiry type' }), { status: 400 });
  } catch (err: any) {
    console.error('[API:admin/enquiries PATCH Error]', err);
    return new Response(JSON.stringify({ error: 'Update failed' }), { status: 500 });
  }
};
