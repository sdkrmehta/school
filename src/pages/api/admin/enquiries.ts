import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { requireAdminAccess } from '../../../lib/adminGuard';
import { errorResponse, jsonResponse, parseJsonRequest } from '../../../lib/http';
import { RATE_LIMIT_PROFILES } from '../../../lib/rateLimit';
import { enquiryPatchSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { isSuperAdminMfaSatisfied } from '../../../services/authService';
import { encryptOptionalString } from '../../../services/cryptoService';
import {
  formatAdmissionRecord,
  formatContactRecord,
  formatFacilityRecord,
} from '../../../services/piiService';
import { erasePersonalRecordById } from '../../../services/retentionService';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
const PRIVILEGED_PII_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const;

const detailQuerySchema = z.object({
  id: z.uuid(),
  type: z.enum(['admission', 'contact', 'facility']),
});

const deleteEnquirySchema = z.object({
  id: z.uuid(),
  type: z.enum(['admission', 'contact', 'facility']),
  reason: z.string().trim().max(120).optional(),
});

function matchesSearch(haystacks: Array<string | null | undefined>, queryLower: string): boolean {
  if (!queryLower) return true;
  return haystacks.some((val) => typeof val === 'string' && val.toLowerCase().includes(queryLower));
}

export const GET: APIRoute = async (context) => {
  const { request, url } = context;
  const detailId = url.searchParams.get('id')?.trim();
  const detailType = url.searchParams.get('type')?.trim().toLowerCase();

  // Single-record unmasked access (restricted to ADMIN/SUPER_ADMIN + mandatory MFA + audited)
  if (detailId) {
    const access = await requireAdminAccess(context, {
      allowedRoles: [...PRIVILEGED_PII_ROLES],
      rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
      requireSuperAdminMfa: true,
      deniedMessage: 'Full unmasked enquiry records are restricted to Administrators.',
      scope: 'enquiry-reveal',
    });
    if (!access.ok) return access.response;

    const validDetail = detailQuerySchema.safeParse({ id: detailId, type: detailType });
    if (!validDetail.success) {
      return errorResponse('Valid enquiry id and type (admission, contact, facility) are required.', 400);
    }

    const { id, type } = validDetail.data;

    try {
      let record: Record<string, unknown> | null = null;
      if (type === 'admission') {
        const row = await prisma.admissionEnquiry.findUnique({ where: { id } });
        if (row) record = await formatAdmissionRecord(row, 'full');
      } else if (type === 'contact') {
        const row = await prisma.contactMessage.findUnique({ where: { id } });
        if (row) record = await formatContactRecord(row, 'full');
      } else {
        const row = await prisma.facilityEnquiry.findUnique({ where: { id } });
        if (row) record = await formatFacilityRecord(row, 'full');
      }

      if (!record) {
        return errorResponse('Enquiry record not found.', 404);
      }

      await logAuditEvent({
        adminUserId: access.admin.id,
        action: 'SENSITIVE_RECORD_ACCESS',
        entity: 'ENQUIRY',
        entityId: id,
        outcome: 'SUCCESS',
        severity: 'INFO',
        details: { enquiryType: type },
        ipAddress: access.ipAddress,
        userAgent: request.headers.get('user-agent'),
      });

      return jsonResponse({ success: true, type, record }, 200, access.rateLimitHeaders);
    } catch (err) {
      console.error('[API:admin/enquiries DETAIL Error]', err instanceof Error ? err.message : 'unknown');
      return errorResponse('Failed to load enquiry details.', 500);
    }
  }

  // Masked list view (STAFF, ADMIN, SUPER_ADMIN)
  const access = await requireAdminAccess(context, {
    allowedRoles: [...ALLOWED_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminRead,
    requireSuperAdminMfa: false,
    scope: 'enquiries-list',
  });
  if (!access.ok) return access.response;

  try {
    const typeParam = (url.searchParams.get('type') || 'all').toLowerCase();
    const statusParam = url.searchParams.get('status')?.trim().toUpperCase();
    const facilityTypeParam = url.searchParams.get('facilityType')?.trim().toUpperCase();
    const q = url.searchParams.get('q')?.trim().slice(0, 100) || '';
    const qLower = q.toLowerCase();

    const pageRaw = Number(url.searchParams.get('page') || '1');
    const pageSizeRaw = Number(url.searchParams.get('pageSize') || '25');
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const pageSize =
      Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(100, Math.floor(pageSizeRaw)) : 25;
    const skip = (page - 1) * pageSize;

    const statusFilter = statusParam && statusParam !== 'ALL' ? { status: statusParam } : {};
    const facilityWhere = {
      ...statusFilter,
      ...(facilityTypeParam && ['HOSTEL', 'TRANSPORT', 'GENERAL'].includes(facilityTypeParam)
        ? { facilityType: facilityTypeParam }
        : {}),
    };

    const fetchAdmissions = typeParam === 'all' || typeParam === 'admission';
    const fetchContacts = typeParam === 'all' || typeParam === 'contact';
    const fetchFacilities = typeParam === 'all' || typeParam === 'facility';

    const scanLimit = q ? 250 : pageSize;
    const scanSkip = q ? 0 : skip;

    const [
      rawAdmissions,
      admissionsCountNoSearch,
      admissionsTotal,
      admissionsNew,
      rawContacts,
      contactsCountNoSearch,
      contactsTotal,
      contactsNew,
      rawFacilities,
      facilitiesCountNoSearch,
      facilitiesTotal,
      facilitiesNew,
    ] = await Promise.all([
      fetchAdmissions
        ? prisma.admissionEnquiry.findMany({
            where: statusFilter,
            orderBy: { createdAt: 'desc' },
            skip: scanSkip,
            take: scanLimit,
          })
        : Promise.resolve([]),
      fetchAdmissions && !q ? prisma.admissionEnquiry.count({ where: statusFilter }) : Promise.resolve(0),
      prisma.admissionEnquiry.count(),
      prisma.admissionEnquiry.count({ where: { status: 'NEW' } }),
      fetchContacts
        ? prisma.contactMessage.findMany({
            where: statusFilter,
            orderBy: { createdAt: 'desc' },
            skip: scanSkip,
            take: scanLimit,
          })
        : Promise.resolve([]),
      fetchContacts && !q ? prisma.contactMessage.count({ where: statusFilter }) : Promise.resolve(0),
      prisma.contactMessage.count(),
      prisma.contactMessage.count({ where: { status: 'NEW' } }),
      fetchFacilities
        ? prisma.facilityEnquiry.findMany({
            where: facilityWhere,
            orderBy: { createdAt: 'desc' },
            skip: scanSkip,
            take: scanLimit,
          })
        : Promise.resolve([]),
      fetchFacilities && !q ? prisma.facilityEnquiry.count({ where: facilityWhere }) : Promise.resolve(0),
      prisma.facilityEnquiry.count(),
      prisma.facilityEnquiry.count({ where: { status: 'NEW' } }),
    ]);

    let admissionsFullOrFiltered = await Promise.all(
      rawAdmissions.map((r) => formatAdmissionRecord(r, 'full'))
    );
    if (qLower) {
      admissionsFullOrFiltered = admissionsFullOrFiltered.filter((r) =>
        matchesSearch([r.studentName, r.parentName, r.phone, r.email, r.applyingForGrade], qLower)
      );
    }
    const admissionsFilteredTotal = q ? admissionsFullOrFiltered.length : admissionsCountNoSearch;
    const pagedAdmissions = q
      ? admissionsFullOrFiltered.slice(skip, skip + pageSize)
      : admissionsFullOrFiltered;
    const admissions = await Promise.all(pagedAdmissions.map((r) => formatAdmissionRecord(r, 'masked')));

    let contactsFullOrFiltered = await Promise.all(
      rawContacts.map((r) => formatContactRecord(r, 'full'))
    );
    if (qLower) {
      contactsFullOrFiltered = contactsFullOrFiltered.filter((r) =>
        matchesSearch([r.fullName, r.subject, r.phone, r.email], qLower)
      );
    }
    const contactsFilteredTotal = q ? contactsFullOrFiltered.length : contactsCountNoSearch;
    const pagedContacts = q
      ? contactsFullOrFiltered.slice(skip, skip + pageSize)
      : contactsFullOrFiltered;
    const contacts = await Promise.all(pagedContacts.map((r) => formatContactRecord(r, 'masked')));

    let facilitiesFullOrFiltered = await Promise.all(
      rawFacilities.map((r) => formatFacilityRecord(r, 'full'))
    );
    if (qLower) {
      facilitiesFullOrFiltered = facilitiesFullOrFiltered.filter((r) =>
        matchesSearch([r.studentName, r.parentName, r.phone, r.grade], qLower)
      );
    }
    const facilitiesFilteredTotal = q ? facilitiesFullOrFiltered.length : facilitiesCountNoSearch;
    const pagedFacilities = q
      ? facilitiesFullOrFiltered.slice(skip, skip + pageSize)
      : facilitiesFullOrFiltered;
    const facilities = await Promise.all(pagedFacilities.map((r) => formatFacilityRecord(r, 'masked')));

    return jsonResponse(
      {
        success: true,
        masked: true,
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
      },
      200,
      access.rateLimitHeaders
    );
  } catch (err) {
    console.error('[API:admin/enquiries GET Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to load enquiries.', 500);
  }
};

export const PATCH: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...ALLOWED_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminMutation,
    requireSuperAdminMfa: false,
    scope: 'enquiries-patch',
  });
  if (!access.ok) return access.response;

  const { request } = context;
  const { admin, ipAddress } = access;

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
    const encryptedNotes =
      input.notes !== undefined ? await encryptOptionalString(input.notes) : undefined;

    if (input.type === 'admission') {
      const updated = await prisma.admissionEnquiry.update({
        where: { id: input.id },
        data: {
          status: input.status,
          ...(encryptedNotes !== undefined ? { notes: encryptedNotes } : {}),
        },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'STATUS_CHANGE',
        entity: 'ENQUIRY',
        entityId: input.id,
        outcome: 'SUCCESS',
        severity: 'INFO',
        details: { enquiryType: 'admission', status: input.status },
        ipAddress,
        userAgent: request.headers.get('user-agent'),
      });
      const masked = await formatAdmissionRecord(updated, 'masked');
      return jsonResponse({ success: true, record: masked }, 200, access.rateLimitHeaders);
    }

    if (input.type === 'contact') {
      const updated = await prisma.contactMessage.update({
        where: { id: input.id },
        data: {
          status: input.status,
          ...(encryptedNotes !== undefined ? { replyNotes: encryptedNotes } : {}),
        },
      });
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'STATUS_CHANGE',
        entity: 'ENQUIRY',
        entityId: input.id,
        outcome: 'SUCCESS',
        severity: 'INFO',
        details: { enquiryType: 'contact', status: input.status },
        ipAddress,
        userAgent: request.headers.get('user-agent'),
      });
      const masked = await formatContactRecord(updated, 'masked');
      return jsonResponse({ success: true, record: masked }, 200, access.rateLimitHeaders);
    }

    const updated = await prisma.facilityEnquiry.update({
      where: { id: input.id },
      data: {
        status: input.status,
        ...(encryptedNotes !== undefined ? { notes: encryptedNotes } : {}),
      },
    });
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'STATUS_CHANGE',
      entity: 'ENQUIRY',
      entityId: input.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { enquiryType: updated.facilityType, status: input.status },
      ipAddress,
      userAgent: request.headers.get('user-agent'),
    });
    const masked = await formatFacilityRecord(updated, 'masked');
    return jsonResponse({ success: true, record: masked }, 200, access.rateLimitHeaders);
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return errorResponse('Enquiry record not found.', 404);
    }
    console.error('[API:admin/enquiries PATCH Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Failed to update enquiry record.', 500);
  }
};

export const DELETE: APIRoute = async (context) => {
  const access = await requireAdminAccess(context, {
    allowedRoles: [...PRIVILEGED_PII_ROLES],
    rateLimitProfile: RATE_LIMIT_PROFILES.adminSensitive,
    requireSuperAdminMfa: true,
    deniedMessage: 'Only Administrators can permanently erase enquiry records.',
    scope: 'enquiries-delete',
  });
  if (!access.ok) return access.response;

  const { admin, ipAddress } = access;
  const { request, url } = context;

  if (!isSuperAdminMfaSatisfied(admin)) {
    return errorResponse('Super Admin MFA verification is required.', 403);
  }

  let rawId = url.searchParams.get('id');
  let rawType = url.searchParams.get('type');
  let reason = 'ADMIN_ERASURE';

  if (!rawId || !rawType) {
    const parsed = await parseJsonRequest<{ id?: string; type?: string; reason?: string }>(
      request,
      4 * 1024
    );
    if (!parsed.ok) return parsed.response;
    rawId = parsed.data.id ?? rawId;
    rawType = parsed.data.type ?? rawType;
    if (parsed.data.reason) reason = parsed.data.reason;
  }

  const valid = deleteEnquirySchema.safeParse({
    id: rawId,
    type: rawType?.toLowerCase(),
    reason,
  });
  if (!valid.success) {
    return errorResponse('Valid enquiry id and type are required for erasure.', 400);
  }

  const entityType =
    valid.data.type === 'admission'
      ? 'ADMISSION_ENQUIRY'
      : valid.data.type === 'contact'
        ? 'CONTACT_MESSAGE'
        : 'FACILITY_ENQUIRY';

  const deleted = await erasePersonalRecordById(
    entityType,
    valid.data.id,
    valid.data.reason || 'ADMIN_ERASURE'
  );
  if (!deleted) {
    return errorResponse('Enquiry record not found.', 404);
  }

  await logAuditEvent({
    adminUserId: admin.id,
    action: 'PERSONAL_DATA_ERASED',
    entity: 'ENQUIRY',
    entityId: valid.data.id,
    outcome: 'SUCCESS',
    severity: 'HIGH',
    details: { enquiryType: valid.data.type, reason: valid.data.reason || 'ADMIN_ERASURE' },
    ipAddress,
    userAgent: request.headers.get('user-agent'),
  });

  return jsonResponse({ success: true, erasedId: valid.data.id }, 200, access.rateLimitHeaders);
};
