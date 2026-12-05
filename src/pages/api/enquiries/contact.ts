import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { contactMessageSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { decryptString } from '../../../services/cryptoService';
import { notifyNewContactMessage } from '../../../services/emailService';
import { encryptContactInput } from '../../../services/piiService';
import { PRIVACY_NOTICE_VERSION, recordEnquiryConsent } from '../../../services/retentionService';
import { verifyTurnstileToken } from '../../../services/turnstileService';

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  try {
    const rate = await checkProfileRateLimit(RATE_LIMIT_PROFILES.contactEnquiry, ipAddress);
    if (!rate.allowed) {
      await logAuditEvent({
        action: 'RATE_LIMIT_EXCEEDED',
        entity: 'ENQUIRY',
        outcome: 'BLOCKED',
        severity: 'WARN',
        details: { endpoint: '/api/enquiries/contact' },
        ipAddress,
        userAgent,
      });
      return errorResponse(
        rate.unavailable
          ? 'Rate limiting service is temporarily unavailable.'
          : `Too many messages from your network. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        rate.unavailable ? 503 : 429,
        createRateLimitHeaders(rate)
      );
    }

    const parsed = await parseJsonRequest(request, 32 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = contactMessageSchema.safeParse(parsed.data);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error: validation.error.issues[0]?.message || 'Please check all contact form fields.',
          errors: z.flattenError(validation.error).fieldErrors,
        },
        400
      );
    }

    const data = validation.data;

    const turnstile = await verifyTurnstileToken(data.turnstileToken, ipAddress, {
      expectedAction: 'contact_enquiry',
    });
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Verification failed.', turnstile.status || 400);
    }

    const encrypted = await encryptContactInput({
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      subject: data.subject,
      message: data.message,
    });

    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const recentCandidates = await prisma.contactMessage.findMany({
      where: {
        emailHash: encrypted.emailHash,
        createdAt: { gte: cutoff },
      },
      select: { id: true, subject: true },
    });

    for (const candidate of recentCandidates) {
      const plainSubject = await decryptString(candidate.subject);
      if (plainSubject.trim().toLowerCase() === data.subject.trim().toLowerCase()) {
        return errorResponse(
          'Your message was already submitted recently. We will respond shortly.',
          409
        );
      }
    }

    const record = await prisma.contactMessage.create({
      data: {
        ...encrypted,
        status: 'NEW',
        consentGiven: true,
        consentNoticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      },
    });

    const consent = await recordEnquiryConsent({
      formType: 'CONTACT',
      entityType: 'CONTACT_MESSAGE',
      entityId: record.id,
      consentGiven: true,
      guardianConfirmed: false,
      noticeVersion: data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION,
      email: data.email,
      phone: data.phone,
      ipAddress,
      userAgent,
    });

    await prisma.contactMessage.update({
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
      details: { type: 'CONTACT', noticeVersion: consent.noticeVersion },
      ipAddress,
      userAgent,
    });

    try {
      await notifyNewContactMessage({
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        subject: data.subject,
        message: data.message,
      });
    } catch (emailErr) {
      console.error(
        '[API:enquiries/contact Email Error]',
        emailErr instanceof Error ? emailErr.message : 'unknown'
      );
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        consentRecordId: consent.consentRecordId,
        message: 'Thank you for contacting S.B. Public School. We have received your message.',
      },
      201
    );
  } catch (err) {
    console.error('[API:enquiries/contact Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse(
      'Unable to send contact message right now. Please try again shortly.',
      500
    );
  }
};
