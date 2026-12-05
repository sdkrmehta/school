import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { admissionEnquirySchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { decryptString } from '../../../services/cryptoService';
import { notifyNewAdmissionEnquiry } from '../../../services/emailService';
import { encryptAdmissionInput } from '../../../services/piiService';
import { PRIVACY_NOTICE_VERSION, recordEnquiryConsent } from '../../../services/retentionService';
import { verifyTurnstileToken } from '../../../services/turnstileService';

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  try {
    const rate = await checkProfileRateLimit(RATE_LIMIT_PROFILES.admissionEnquiry, ipAddress);
    if (!rate.allowed) {
      await logAuditEvent({
        action: 'RATE_LIMIT_EXCEEDED',
        entity: 'ENQUIRY',
        outcome: 'BLOCKED',
        severity: 'WARN',
        details: { endpoint: '/api/enquiries/admission' },
        ipAddress,
        userAgent,
      });
      return errorResponse(
        rate.unavailable
          ? 'Rate limiting service is temporarily unavailable.'
          : `Too many submissions from your network. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        rate.unavailable ? 503 : 429,
        createRateLimitHeaders(rate)
      );
    }

    const parsed = await parseJsonRequest(request, 32 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = admissionEnquirySchema.safeParse(parsed.data);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error:
            validation.error.issues[0]?.message ||
            'Please check all required admission form fields.',
          errors: z.flattenError(validation.error).fieldErrors,
        },
        400
      );
    }

    const data = validation.data;

    const turnstile = await verifyTurnstileToken(data.turnstileToken, ipAddress, {
      expectedAction: 'admission_enquiry',
    });
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Verification failed.', turnstile.status || 400);
    }

    const encrypted = await encryptAdmissionInput({
      studentName: data.studentName,
      dateOfBirth: data.dateOfBirth || null,
      gender: data.gender || null,
      applyingForGrade: data.applyingForGrade,
      academicYear: data.academicYear,
      parentName: data.parentName,
      relationship: data.relationship,
      email: data.email,
      phone: data.phone,
      alternatePhone: data.alternatePhone || null,
      address: null,
      city: data.city || null,
      state: data.state || 'Jharkhand',
      pincode: null,
      isHostelRequired: data.isHostelRequired,
      isTransportRequired: data.isTransportRequired,
      previousSchool: data.previousSchool || null,
      comments: data.comments || null,
    });

    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const recentCandidates = await prisma.admissionEnquiry.findMany({
      where: {
        phoneHash: encrypted.phoneHash,
        applyingForGrade: data.applyingForGrade,
        createdAt: { gte: cutoff },
      },
      select: { id: true, studentName: true },
    });

    for (const candidate of recentCandidates) {
      const plainStudent = await decryptString(candidate.studentName);
      if (plainStudent.trim().toLowerCase() === data.studentName.trim().toLowerCase()) {
        return errorResponse(
          'An admission enquiry for this student was submitted very recently. Our Admissions Office will contact you shortly.',
          409
        );
      }
    }

    const record = await prisma.admissionEnquiry.create({
      data: {
        ...encrypted,
        status: 'NEW',
        consentGiven: true,
        guardianConfirmed: true,
        consentNoticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      },
    });

    const consent = await recordEnquiryConsent({
      formType: 'ADMISSION',
      entityType: 'ADMISSION_ENQUIRY',
      entityId: record.id,
      consentGiven: true,
      guardianConfirmed: true,
      noticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      email: data.email,
      phone: data.phone,
      ipAddress,
      userAgent,
    });

    await prisma.admissionEnquiry.update({
      where: { id: record.id },
      data: {
        consentRecordId: consent.consentRecordId,
        consentAt: consent.consentedAt,
        retentionExpiresAt: consent.retentionExpiresAt,
      },
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: record.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: {
        type: 'ADMISSION',
        grade: data.applyingForGrade,
        noticeVersion: consent.noticeVersion,
      },
      ipAddress,
      userAgent,
    });

    try {
      await notifyNewAdmissionEnquiry({
        studentName: data.studentName,
        applyingForGrade: data.applyingForGrade,
        parentName: data.parentName,
        email: data.email,
        phone: data.phone,
        isHostelRequired: data.isHostelRequired,
        isTransportRequired: data.isTransportRequired,
        comments: data.comments || null,
      });
    } catch (emailErr) {
      console.error(
        '[API:enquiries/admission Email Error]',
        emailErr instanceof Error ? emailErr.message : 'unknown'
      );
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        consentRecordId: consent.consentRecordId,
        message: 'Thank you! Your admission enquiry has been received by S.B. Public School.',
      },
      201
    );
  } catch (err) {
    console.error(
      '[API:enquiries/admission Error]',
      err instanceof Error ? err.message : 'unknown'
    );
    return errorResponse(
      'Unable to submit admission enquiry right now. Please try again shortly.',
      500
    );
  }
};
