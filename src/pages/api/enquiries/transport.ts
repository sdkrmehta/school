import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { facilityEnquirySchema } from '../../../lib/validation';
import { sendEmail } from '../../../services/emailService';
import { logAuditEvent } from '../../../services/auditService';
import { SCHOOL_CONFIG } from '../../../config/school';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();

    const parseResult = facilityEnquirySchema.safeParse({ ...body, facilityType: 'TRANSPORT' });
    if (!parseResult.success) {
      const errorMsg = parseResult.error.errors.map(e => e.message).join(', ');
      return new Response(JSON.stringify({ success: false, error: errorMsg }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = parseResult.data;

    const enquiry = await prisma.facilityEnquiry.create({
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

    await sendEmail({
      to: process.env.NOTIFICATION_EMAIL || SCHOOL_CONFIG.contact.emailGeneral,
      subject: `[Transportation Enquiry] ${data.studentName} - Pickup Point: ${data.details.slice(0, 30)}`,
      html: `
        <h3>New Transportation / Bus Route Enquiry</h3>
        <p><strong>Student:</strong> ${data.studentName} (${data.grade})</p>
        <p><strong>Parent:</strong> ${data.parentName}</p>
        <p><strong>Phone:</strong> ${data.phone}</p>
        <p><strong>Pickup Landmark / Area:</strong> ${data.details}</p>
      `,
    });

    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: enquiry.id,
      details: `Transport enquiry for ${data.studentName}`,
      request,
    });

    return new Response(JSON.stringify({ success: true, id: enquiry.id }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: 'Internal server error.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
