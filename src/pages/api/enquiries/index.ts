import type { APIRoute } from 'astro';
import { z } from 'zod';
import prisma from '../../../db/prisma';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { unifiedEnquirySchema, type EnquirySection } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import {
  computeBlindIndex,
  decryptString,
  encryptOptionalString,
} from '../../../services/cryptoService';
import { notifyNewUnifiedEnquiry } from '../../../services/emailService';
import {
  encryptAdmissionInput,
  encryptContactInput,
  encryptFacilityInput,
} from '../../../services/piiService';
import { PRIVACY_NOTICE_VERSION, recordEnquiryConsent } from '../../../services/retentionService';
import { verifyTurnstileToken } from '../../../services/turnstileService';

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

const SECTION_LABELS: Record<EnquirySection, string> = {
  ADMISSION: 'Admissions',
  HOSTEL: 'Hostel Boarding',
  TRANSPORT: 'School Bus Transportation',
  GENERAL: 'General Enquiry',
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  try {
    const rate = await checkProfileRateLimit(RATE_LIMIT_PROFILES.unifiedEnquiry, ipAddress);
    if (!rate.allowed) {
      await logAuditEvent({
        action: 'RATE_LIMIT_EXCEEDED',
        entity: 'ENQUIRY',
        outcome: 'BLOCKED',
        severity: 'WARN',
        details: { endpoint: '/api/enquiries' },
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

    const validation = unifiedEnquirySchema.safeParse(parsed.data);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error: validation.error.issues[0]?.message || 'Please check all required enquiry fields.',
          errors: z.flattenError(validation.error).fieldErrors,
        },
        400
      );
    }

    const data = validation.data;
    const sections = data.sections;
    const hasAdmission = sections.includes('ADMISSION');
    const hasHostel = sections.includes('HOSTEL');
    const hasTransport = sections.includes('TRANSPORT');
    const hasGeneral = sections.includes('GENERAL');

    const turnstile = await verifyTurnstileToken(data.turnstileToken, ipAddress, {
      expectedAction: 'unified_enquiry',
    });
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Verification failed.', turnstile.status || 400);
    }

    const studentName = (data.studentName || '').trim();
    const email = (data.email || '').trim();
    const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);

    const [phoneHash, emailHash] = await Promise.all([
      computeBlindIndex(data.phone, 'phone'),
      email ? computeBlindIndex(email, 'email') : Promise.resolve(null),
    ]);

    // Pre-flight duplicate checks across all selected sections before writing any record
    if (hasAdmission && phoneHash) {
      const candidates = await prisma.admissionEnquiry.findMany({
        where: { phoneHash, applyingForGrade: data.grade, createdAt: { gte: cutoff } },
        select: { id: true, studentName: true },
      });
      for (const candidate of candidates) {
        const plain = await decryptString(candidate.studentName);
        if (plain.trim().toLowerCase() === studentName.toLowerCase()) {
          return errorResponse(
            'An admission enquiry for this student was already submitted very recently.',
            409
          );
        }
      }
    }

    if (hasHostel && phoneHash) {
      const candidates = await prisma.facilityEnquiry.findMany({
        where: { facilityType: 'HOSTEL', phoneHash, createdAt: { gte: cutoff } },
        select: { id: true, studentName: true },
      });
      for (const candidate of candidates) {
        const plain = await decryptString(candidate.studentName);
        if (plain.trim().toLowerCase() === studentName.toLowerCase()) {
          return errorResponse(
            'Your hostel enquiry for this student was already received recently.',
            409
          );
        }
      }
    }

    if (hasTransport && phoneHash) {
      const candidates = await prisma.facilityEnquiry.findMany({
        where: { facilityType: 'TRANSPORT', phoneHash, createdAt: { gte: cutoff } },
        select: { id: true, studentName: true },
      });
      for (const candidate of candidates) {
        const plain = await decryptString(candidate.studentName);
        if (plain.trim().toLowerCase() === studentName.toLowerCase()) {
          return errorResponse(
            'Your transport enquiry for this student was already received recently.',
            409
          );
        }
      }
    }

    if (hasGeneral && emailHash) {
      const targetSubject = (data.subject || '').trim().toLowerCase();
      const candidates = await prisma.contactMessage.findMany({
        where: { emailHash, createdAt: { gte: cutoff } },
        select: { id: true, subject: true },
      });
      for (const candidate of candidates) {
        const plainSubject = await decryptString(candidate.subject);
        if (plainSubject.trim().toLowerCase() === targetSubject) {
          return errorResponse(
            'Your general enquiry message was already submitted recently. We will respond shortly.',
            409
          );
        }
      }
    }

    const referenceId = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
    const noticeVersion = data.privacyNoticeVersion || PRIVACY_NOTICE_VERSION;
    const sectionLabels = sections.map((s) => SECTION_LABELS[s]);
    const encryptedBundleNote =
      sections.length > 1
        ? await encryptOptionalString(
            `Combined Enquiry Ref: ${referenceId} (${sectionLabels.join(' + ')})`
          )
        : null;

    const created: {
      admissionId?: string;
      hostelId?: string;
      transportId?: string;
      contactId?: string;
    } = {};

    if (hasAdmission) {
      const encrypted = await encryptAdmissionInput({
        studentName,
        dateOfBirth: data.dateOfBirth || null,
        gender: data.gender || null,
        applyingForGrade: data.grade,
        academicYear: data.academicYear,
        parentName: data.parentName,
        relationship: data.relationship,
        email,
        phone: data.phone,
        alternatePhone: null,
        address: null,
        city: data.city || null,
        state: data.state || 'Jharkhand',
        pincode: null,
        isHostelRequired: hasHostel,
        isTransportRequired: hasTransport,
        previousSchool: data.previousSchool || null,
        comments: data.comments || null,
      });

      const record = await prisma.admissionEnquiry.create({
        data: {
          ...encrypted,
          status: 'NEW',
          notes: encryptedBundleNote,
          consentGiven: true,
          guardianConfirmed: true,
          consentNoticeVersion: noticeVersion,
        },
      });

      const consent = await recordEnquiryConsent({
        formType: 'ADMISSION',
        entityType: 'ADMISSION_ENQUIRY',
        entityId: record.id,
        consentGiven: true,
        guardianConfirmed: true,
        noticeVersion,
        email,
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
      created.admissionId = record.id;
    }

    if (hasHostel) {
      const encrypted = await encryptFacilityInput({
        facilityType: 'HOSTEL',
        parentName: data.parentName,
        studentName,
        grade: data.grade,
        phone: data.phone,
        email,
        details: (data.hostelDetails || '').trim(),
      });

      const record = await prisma.facilityEnquiry.create({
        data: {
          ...encrypted,
          status: 'NEW',
          notes: encryptedBundleNote,
          consentGiven: true,
          guardianConfirmed: true,
          consentNoticeVersion: noticeVersion,
        },
      });

      const consent = await recordEnquiryConsent({
        formType: 'HOSTEL',
        entityType: 'FACILITY_ENQUIRY',
        entityId: record.id,
        consentGiven: true,
        guardianConfirmed: true,
        noticeVersion,
        email: email || null,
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
      created.hostelId = record.id;
    }

    if (hasTransport) {
      const encrypted = await encryptFacilityInput({
        facilityType: 'TRANSPORT',
        parentName: data.parentName,
        studentName,
        grade: data.grade,
        phone: data.phone,
        email,
        details: (data.transportDetails || '').trim(),
      });

      const record = await prisma.facilityEnquiry.create({
        data: {
          ...encrypted,
          status: 'NEW',
          notes: encryptedBundleNote,
          consentGiven: true,
          guardianConfirmed: true,
          consentNoticeVersion: noticeVersion,
        },
      });

      const consent = await recordEnquiryConsent({
        formType: 'TRANSPORT',
        entityType: 'FACILITY_ENQUIRY',
        entityId: record.id,
        consentGiven: true,
        guardianConfirmed: true,
        noticeVersion,
        email: email || null,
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
      created.transportId = record.id;
    }

    if (hasGeneral) {
      const encrypted = await encryptContactInput({
        fullName: data.parentName,
        email,
        phone: data.phone,
        subject: (data.subject || '').trim(),
        message: (data.message || '').trim(),
      });

      const record = await prisma.contactMessage.create({
        data: {
          ...encrypted,
          status: 'NEW',
          replyNotes: encryptedBundleNote,
          consentGiven: true,
          consentNoticeVersion: noticeVersion,
        },
      });

      const consent = await recordEnquiryConsent({
        formType: 'CONTACT',
        entityType: 'CONTACT_MESSAGE',
        entityId: record.id,
        consentGiven: true,
        guardianConfirmed: hasAdmission || hasHostel || hasTransport,
        noticeVersion,
        email,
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
      created.contactId = record.id;
    }

    const primaryId =
      created.admissionId || created.hostelId || created.transportId || created.contactId || referenceId;

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: primaryId,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: {
        type: 'UNIFIED',
        sections,
        referenceId,
        noticeVersion,
      },
      ipAddress,
      userAgent,
    });

    try {
      await notifyNewUnifiedEnquiry({
        referenceId,
        sections,
        parentName: data.parentName,
        phone: data.phone,
        email: email || null,
        studentName: studentName || null,
        grade: hasAdmission || hasHostel || hasTransport ? data.grade : null,
        comments: hasAdmission ? data.comments || null : null,
        hostelDetails: hasHostel ? data.hostelDetails || null : null,
        transportDetails: hasTransport ? data.transportDetails || null : null,
        subject: hasGeneral ? data.subject || null : null,
        message: hasGeneral ? data.message || null : null,
      });
    } catch (emailErr) {
      console.error(
        '[API:enquiries Email Error]',
        emailErr instanceof Error ? emailErr.message : 'unknown'
      );
    }

    return jsonResponse(
      {
        success: true,
        id: primaryId,
        referenceId,
        sections,
        created,
        message: `Thank you! Your enquiry for ${sectionLabels.join(', ')} has been submitted successfully.`,
      },
      201
    );
  } catch (err) {
    console.error('[API:enquiries Error]', err instanceof Error ? err.message : 'unknown');
    return errorResponse('Unable to submit enquiry right now. Please try again shortly.', 500);
  }
};
