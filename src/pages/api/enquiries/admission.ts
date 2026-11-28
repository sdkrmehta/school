import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { admissionEnquirySchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse, getClientIp } from '../../../lib/http';
import { checkRateLimit } from '../../../lib/rateLimit';
import { verifyTurnstileToken } from '../../../services/turnstileService';
import { notifyNewAdmissionEnquiry } from '../../../services/emailService';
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

    const parsed = await parseJsonRequest(request, 32 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = admissionEnquirySchema.safeParse(parsed.data);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error: validation.error.issues[0]?.message || 'Please check all required admission form fields.',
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
    const existing = await prisma.admissionEnquiry.findFirst({
      where: {
        phone: data.phone,
        studentName: data.studentName,
        applyingForGrade: data.applyingForGrade,
        createdAt: { gte: cutoff },
      },
      select: { id: true },
    });

    if (existing) {
      return errorResponse(
        'An admission enquiry for this student was submitted very recently. Our Admissions Office will contact you shortly.',
        409
      );
    }

    const record = await prisma.admissionEnquiry.create({
      data: {
        studentName: data.studentName,
        applyingForGrade: data.applyingForGrade,
        academicYear: data.academicYear,
        dateOfBirth: data.dateOfBirth || null,
        gender: data.gender || null,
        parentName: data.parentName,
        relationship: data.relationship,
        email: data.email,
        phone: data.phone,
        alternatePhone: data.alternatePhone || null,
        city: data.city || null,
        state: data.state || 'Jharkhand',
        isHostelRequired: data.isHostelRequired,
        isTransportRequired: data.isTransportRequired,
        previousSchool: data.previousSchool || null,
        comments: data.comments || null,
        status: 'NEW',
      },
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: record.id,
      details: `New admission enquiry submitted (${data.applyingForGrade})`,
      request,
    });

    try {
      await notifyNewAdmissionEnquiry({
        studentName: record.studentName,
        applyingForGrade: record.applyingForGrade,
        parentName: record.parentName,
        email: record.email,
        phone: record.phone,
        isHostelRequired: record.isHostelRequired,
        isTransportRequired: record.isTransportRequired,
        comments: record.comments,
      });
    } catch (emailErr) {
      console.error('[API:enquiries/admission Email Error]', emailErr);
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        message: 'Thank you! Your admission enquiry has been received by S.B. Public School.',
      },
      201
    );
  } catch (err) {
    console.error('[API:enquiries/admission Error]', err);
    return errorResponse('Unable to submit admission enquiry right now. Please try again shortly.', 500);
  }
};
