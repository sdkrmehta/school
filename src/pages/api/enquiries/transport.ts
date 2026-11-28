import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { facilityEnquirySchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse, getClientIp } from '../../../lib/http';
import { checkRateLimit } from '../../../lib/rateLimit';
import { verifyTurnstileToken } from '../../../services/turnstileService';
import { notifyNewFacilityEnquiry } from '../../../services/emailService';
import { logAuditEvent } from '../../../services/auditService';

const ENQUIRY_WINDOW_MS = 15 * 60 * 1000;
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export const POST: APIRoute = async ({ request }) => {
  try {
    const clientIp = getClientIp(request);
    const rate = checkRateLimit(`enquiry:public:${clientIp}`, 12, ENQUIRY_WINDOW_MS, ENQUIRY_WINDOW_MS);
    if (!rate.allowed) {
      return errorResponse(
        `Too many submissions from your network. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        429,
        { 'Retry-After': String(rate.retryAfterSeconds) }
      );
    }

    const parsed = await parseJsonRequest<Record<string, unknown>>(request, 24 * 1024);
    if (!parsed.ok) return parsed.response;

    const candidate = { ...parsed.data, facilityType: 'TRANSPORT' };
    const validation = facilityEnquirySchema.safeParse(candidate);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error: validation.error.issues[0]?.message || 'Please check all required transport enquiry fields.',
          errors: validation.error.flatten().fieldErrors,
        },
        400
      );
    }

    const data = validation.data;

    const turnstile = await verifyTurnstileToken(data.turnstileToken, clientIp);
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Verification failed.', 400);
    }

    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const existing = await prisma.facilityEnquiry.findFirst({
      where: {
        facilityType: 'TRANSPORT',
        phone: data.phone,
        studentName: data.studentName,
        createdAt: { gte: cutoff },
      },
      select: { id: true },
    });

    if (existing) {
      return errorResponse(
        'A transport enquiry for this student was submitted very recently. Our Transport Desk will contact you soon.',
        409
      );
    }

    const record = await prisma.facilityEnquiry.create({
      data: {
        facilityType: 'TRANSPORT',
        parentName: data.parentName,
        studentName: data.studentName,
        grade: data.grade,
        phone: data.phone,
        email: data.email || null,
        details: data.details,
        status: 'NEW',
      },
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: record.id,
      details: `New TRANSPORT enquiry submitted (${data.grade})`,
      request,
    });

    try {
      await notifyNewFacilityEnquiry({
        facilityType: 'TRANSPORT',
        studentName: record.studentName,
        grade: record.grade,
        parentName: record.parentName,
        phone: record.phone,
        email: record.email,
        details: record.details,
      });
    } catch (emailErr) {
      console.error('[API:enquiries/transport Email Error]', emailErr);
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        message: 'Thank you! Your school transport enquiry has been submitted.',
      },
      201
    );
  } catch (err) {
    console.error('[API:enquiries/transport Error]', err);
    return errorResponse('Unable to submit transport enquiry right now.', 500);
  }
};
