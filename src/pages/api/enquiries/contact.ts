import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { contactMessageSchema } from '../../../lib/validation';
import { parseJsonRequest, jsonResponse, errorResponse, getClientIp } from '../../../lib/http';
import { checkRateLimit } from '../../../lib/rateLimit';
import { verifyTurnstileToken } from '../../../services/turnstileService';
import { notifyNewContactMessage } from '../../../services/emailService';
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

    const validation = contactMessageSchema.safeParse(parsed.data);
    if (!validation.success) {
      return jsonResponse(
        {
          success: false,
          error: validation.error.issues[0]?.message || 'Please check all required contact fields.',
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
    const existing = await prisma.contactMessage.findFirst({
      where: {
        phone: data.phone,
        subject: data.subject,
        createdAt: { gte: cutoff },
      },
      select: { id: true },
    });

    if (existing) {
      return errorResponse(
        'Your message was submitted very recently. Our school office will respond during working hours.',
        409
      );
    }

    const record = await prisma.contactMessage.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        subject: data.subject,
        message: data.message,
        status: 'NEW',
      },
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: record.id,
      details: 'New contact message submitted',
      request,
    });

    try {
      await notifyNewContactMessage({
        fullName: record.fullName,
        email: record.email,
        phone: record.phone,
        subject: record.subject,
        message: record.message,
      });
    } catch (emailErr) {
      console.error('[API:enquiries/contact Email Error]', emailErr);
    }

    return jsonResponse(
      {
        success: true,
        id: record.id,
        message: 'Thank you for contacting S.B. Public School. We have received your message.',
      },
      201
    );
  } catch (err) {
    console.error('[API:enquiries/contact Error]', err);
    return errorResponse('Unable to send message right now. Please try again shortly.', 500);
  }
};
