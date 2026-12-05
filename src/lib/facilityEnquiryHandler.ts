import { z } from 'zod';
import prisma from '../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from './http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from './rateLimit';
import { facilityEnquirySchema } from './validation';
import { logAuditEvent } from '../services/auditService';
import { decryptString } from '../services/cryptoService';
import { notifyNewFacilityEnquiry } from '../services/emailService';
import { encryptFacilityInput } from '../services/piiService';
import { PRIVACY_NOTICE_VERSION, recordEnquiryConsent } from '../services/retentionService';
import { verifyTurnstileToken } from '../services/turnstileService';

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export async function handleFacilityEnquiryPost(
  facilityType: 'HOSTEL' | 'TRANSPORT',
  context: { request: Request; clientAddress?: string }
): Promise<Response> {
  const { request, clientAddress } = context;
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');
  const profile =
    facilityType === 'HOSTEL'
      ? RATE_LIMIT_PROFILES.hostelEnquiry
      : RATE_LIMIT_PROFILES.transportEnquiry;
  const expectedAction = facilityType === 'HOSTEL' ? 'hostel_enquiry' : 'transport_enquiry';

  try {
    const rate = await checkProfileRateLimit(profile, ipAddress);
    if (!rate.allowed) {
      await logAuditEvent({
        action: 'RATE_LIMIT_EXCEEDED',
        entity: 'ENQUIRY',
        outcome: 'BLOCKED',
        severity: 'WARN',
        details: { endpoint: `/api/enquiries/${facilityType.toLowerCase()}` },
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

    const validation = facilityEnquirySchema.safeParse({
      ...(parsed.data as Record<string, unknown>),
      facilityType,
    });
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error:
            validation.error.issues[0]?.message || 'Please check all required enquiry fields.',
          errors: z.flattenError(validation.error).fieldErrors,
        },
        400
      );
    }

    const data = validation.data;
    const turnstile = await verifyTurnstileToken(data.turnstileToken, ipAddress, {
      expectedAction,
    });
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Verification failed.', turnstile.status || 400);
    }

    const encrypted = await encryptFacilityInput({
      facilityType,
      parentName: data.parentName,
      studentName: data.studentName,
      grade: data.grade,
      phone: data.phone,
      email: data.email || '',
      details: data.details,
    });

    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const recentCandidates = await prisma.facilityEnquiry.findMany({
      where: {
        facilityType,
        phoneHash: encrypted.phoneHash,
        createdAt: { gte: cutoff },
      },
      select: { id: true, studentName: true },
    });

    for (const candidate of recentCandidates) {
      const plainStudent = await decryptString(candidate.studentName);
      if (plainStudent.trim().toLowerCase() === data.studentName.trim().toLowerCase()) {
        return errorResponse(
          `Your ${facilityType.toLowerCase()} enquiry for this student was already received recently.`,
          409
        );
      }
    }

    const record = await prisma.facilityEnquiry.create({
      data: {
        ...encrypted,
        status: 'NEW',
        consentGiven: true,
        guardianConfirmed: true,
        consentNoticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      },
    });

    const consent = await recordEnquiryConsent({
      formType: facilityType,
      entityType: 'FACILITY_ENQUIRY',
      entityId: record.id,
      consentGiven: true,
      guardianConfirmed: true,
      noticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      email: data.email || null,
      phone: data.phone,
      ipAddress,
      userAgent,
    });

    await prisma.facilityEnquiry.update({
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
      details: { facilityType, grade: data.grade, noticeVersion: consent.noticeVersion },
      ipAddress,
      userAgent,
    });

    try {
      await notifyNewFacilityEnquiry({
        facilityType,
        studentName: data.studentName,
        grade: data.grade,
        parentName: data.parentName,
        phone: data.phone,
        email: data.email || null,
        details: data.details,
      });
    } catch (emailErr) {
      console.error(
        `[API:enquiries/${facilityType.toLowerCase()} Email Error]`,
        emailErr instanceof Error ? emailErr.message : 'unknown'
      );
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        consentRecordId: consent.consentRecordId,
        message:
          facilityType === 'HOSTEL'
            ? 'Thank you! Your hostel boarding enquiry has been submitted to our Residential Care Office.'
            : 'Thank you! Your transportation enquiry has been submitted to our Transport Coordinator.',
      },
      201
    );
  } catch (err) {
    console.error(
      `[API:enquiries/${facilityType.toLowerCase()} Error]`,
      err instanceof Error ? err.message : 'unknown'
    );
    return errorResponse(
      `Unable to submit ${facilityType.toLowerCase()} enquiry right now. Please try again shortly.`,
      500
    );
  }
}
