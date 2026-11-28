import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { getAuthenticatedAdmin, hasRequiredRole } from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { enquiryPatchSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse } from '../../../lib/http';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;

export const GET: APIRoute = async ({ request, cookies, url }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized access.', 401);
  if (!hasRequiredRole(admin, ALLOWED_ROLES)) {
    return errorResponse('Insufficient permissions.', 403);
  }

  try {
    const typeParam = (url.searchParams.get('type') || 'all').toLowerCase();
    const statusParam = url.searchParams.get('status')?.trim().toUpperCase();
    const facilityTypeParam = url.searchParams.get('facilityType')?.trim().toUpperCase();
    const q = url.searchParams.get('q')?.trim().slice(0, 100) || '';

    const pageRaw = Number(url.searchParams.get('page') || '1');
    const pageSizeRaw = Number(url.searchParams.get('pageSize') || '25');
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const pageSize =
      Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(100, Math.floor(pageSizeRaw)) : 25;
    const skip = (page - 1) * pageSize;

    const statusFilter = statusParam && statusParam !== 'ALL' ? { status: statusParam } : {};

    const admissionWhere = {
      ...statusFilter,
      ...(q
        ? {
            OR: [
              { studentName: { contains: q } },
              { parentName: { contains: q } },
              { phone: { contains: q } },
              { email: { contains: q } },
              { applyingForGrade: { contains: q } },
            ],
          }
        : {}),
    };

    const contactWhere = {
      ...statusFilter,
      ...(q
        ? {
            OR: [
              { fullName: { contains: q } },
              { subject: { contains: q } },
              { phone: { contains: q } },
              { email: { contains: q } },
            ],
          }
        : {}),
    };

    const facilityWhere = {
      ...statusFilter,
      ...(facilityTypeParam && ['HOSTEL', 'TRANSPORT', 'GENERAL'].includes(facilityTypeParam)
        ? { facilityType: facilityTypeParam }
        : {}),
      ...(q
        ? {
            OR: [
              { studentName: { contains: q } },
              { parentName: { contains: q } },
              { phone: { contains: q } },
              { grade: { contains: q } },
            ],
          }
        : {}),
    };

    const fetchAdmissions = typeParam === 'all' || typeParam === 'admission';
    const fetchContacts = typeParam === 'all' || typeParam === 'contact';
    const fetchFacilities = typeParam === 'all' || typeParam === 'facility';

    const [
      admissions,
      admissionsFilteredTotal,
      admissionsTotal,
      admissionsNew,
      contacts,
      contactsFilteredTotal,
      contactsTotal,
      contactsNew,
      facilities,
      facilitiesFilteredTotal,
      facilitiesTotal,
      facilitiesNew,
    ] = await Promise.all([
      fetchAdmissions
        ? prisma.admissionEnquiry.findMany({
            where: admissionWhere,
            orderBy: { createdAt: 'desc' },
            skip,
            take: pageSize,
          })
        : Promise.resolve([]),
      fetchAdmissions ? prisma.admissionEnquiry.count({ where: admissionWhere }) : Promise.resolve(0),
      prisma.admissionEnquiry.count(),
      prisma.admissionEnquiry.count({ where: { status: 'NEW' } }),
      fetchContacts
        ? prisma.contactMessage.findMany({
            where: contactWhere,
            orderBy: { createdAt: 'desc' },
            skip,
            take: pageSize,
          })
        : Promise.resolve([]),
      fetchContacts ? prisma.contactMessage.count({ where: contactWhere }) : Promise.resolve(0),
      prisma.contactMessage.count(),
      prisma.contactMessage.count({ where: { status: 'NEW' } }),
      fetchFacilities
        ? prisma.facilityEnquiry.findMany({
            where: facilityWhere,
            orderBy: { createdAt: 'desc' },
            skip,
            take: pageSize,
          })
        : Promise.resolve([]),
      fetchFacilities ? prisma.facilityEnquiry.count({ where: facilityWhere }) : Promise.resolve(0),
      prisma.facilityEnquiry.count(),
      prisma.facilityEnquiry.count({ where: { status: 'NEW' } }),
    ]);

    return jsonResponse({
      success: true,
      admissions,
      contacts,
      facilities,
      counts: {
        admissionsTotal,
        admissionsNew,
        admissionsFilteredTotal,
        contactsTotal,
        contactsNew,
        contactsFilteredTotal,
        facilitiesTotal,
        facilitiesNew,
        facilitiesFilteredTotal,
      },
      pagination: { page, pageSize },
    });
  } catch (err) {
    console.error('[API:admin/enquiries GET Error]', err);
    return errorResponse('Failed to load enquiries.', 500);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) return errorResponse('Unauthorized.', 401);
  if (!hasRequiredRole(admin, ALLOWED_ROLES)) {
    return errorResponse('Insufficient permissions.', 403);
  }

  try {
    const parsed = await parseJsonRequest(request, 16 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = enquiryPatchSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(
        validation.error.issues[0]?.message || 'Invalid status update payload.',
        400
      );
    }

    const input = validation.data;

    if (input.type === 'admission') {
      const updated = await prisma.admissionEnquiry.update({
        where: { id: input.id },
        data: {
          status: input.status,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'STATUS_CHANGE',
        entity: 'ENQUIRY',
        entityId: input.id,
        details: `Admission enquiry status changed to ${input.status}`,
        request,
      });
      return jsonResponse({ success: true, record: updated });
    }

    if (input.type === 'contact') {
      const updated = await prisma.contactMessage.update({
        where: { id: input.id },
        data: {
          status: input.status,
          ...(input.notes !== undefined ? { replyNotes: input.notes } : {}),
        },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'STATUS_CHANGE',
        entity: 'ENQUIRY',
        entityId: input.id,
        details: `Contact message status changed to ${input.status}`,
        request,
      });
      return jsonResponse({ success: true, record: updated });
    }

    const updated = await prisma.facilityEnquiry.update({
      where: { id: input.id },
      data: {
        status: input.status,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'STATUS_CHANGE',
      entity: 'ENQUIRY',
      entityId: input.id,
      details: `${updated.facilityType} facility enquiry status changed to ${input.status}`,
      request,
    });
    return jsonResponse({ success: true, record: updated });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Enquiry record not found.', 404);
    }
    console.error('[API:admin/enquiries PATCH Error]', err);
    return errorResponse('Failed to update enquiry record.', 500);
  }
};
