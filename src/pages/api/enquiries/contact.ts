import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { contactMessageSchema } from '../../../lib/validation';
import { sendEmail } from '../../../services/emailService';
import { logAuditEvent } from '../../../services/auditService';
import { SCHOOL_CONFIG } from '../../../config/school';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();

    const parseResult = contactMessageSchema.safeParse(body);
    if (!parseResult.success) {
      const errorMsg = parseResult.error.errors.map(e => e.message).join(', ');
      return new Response(JSON.stringify({ success: false, error: errorMsg }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = parseResult.data;

    const message = await prisma.contactMessage.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        subject: data.subject,
        message: data.message,
        status: 'NEW',
      },
    });

    // Notify School General Inbox
    await sendEmail({
      to: process.env.NOTIFICATION_EMAIL || SCHOOL_CONFIG.contact.emailGeneral,
      subject: `[Contact Enquiry] ${data.subject} - from ${data.fullName}`,
      html: `
        <h3>New Contact Message Received</h3>
        <p><strong>From:</strong> ${data.fullName} (&lt;${data.email}&gt;)</p>
        <p><strong>Phone:</strong> ${data.phone}</p>
        <p><strong>Subject:</strong> ${data.subject}</p>
        <p><strong>Message:</strong></p>
        <blockquote style="background:#f7f5f0; padding:12px; border-left:4px solid #16213e;">${data.message}</blockquote>
      `,
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: message.id,
      details: `Contact message from ${data.fullName}: ${data.subject}`,
      request,
    });

    return new Response(JSON.stringify({ success: true, id: message.id }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('[API:contactMessage Error]', err);
    return new Response(JSON.stringify({ success: false, error: 'Internal server error.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
