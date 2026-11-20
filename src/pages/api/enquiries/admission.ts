import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { admissionEnquirySchema } from '../../../lib/validation';
import { notifyNewAdmissionEnquiry } from '../../../services/emailService';
import { logAuditEvent } from '../../../services/auditService';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();

    // 1. Zod Validation
    const parseResult = admissionEnquirySchema.safeParse(body);
    if (!parseResult.success) {
      const errorMsg = parseResult.error.errors.map(e => e.message).join(', ');
      return new Response(JSON.stringify({ success: false, error: errorMsg }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = parseResult.data;

    // 2. Persist to Database via Prisma
    const enquiry = await prisma.admissionEnquiry.create({
      data: {
        studentName: data.studentName,
        applyingForGrade: data.applyingForGrade,
        academicYear: data.academicYear,
        dateOfBirth: data.dateOfBirth,
        gender: data.gender,
        parentName: data.parentName,
        relationship: data.relationship,
        email: data.email,
        phone: data.phone,
        alternatePhone: data.alternatePhone,
        city: data.city,
        state: data.state,
        isHostelRequired: data.isHostelRequired,
        isTransportRequired: data.isTransportRequired,
        previousSchool: data.previousSchool,
        comments: data.comments,
        status: 'NEW',
      },
    });

    // 3. Dispatch Email Notification
    await notifyNewAdmissionEnquiry({
      studentName: enquiry.studentName,
      applyingForGrade: enquiry.applyingForGrade,
      parentName: enquiry.parentName,
      email: enquiry.email,
      phone: enquiry.phone,
      isHostelRequired: enquiry.isHostelRequired,
      isTransportRequired: enquiry.isTransportRequired,
      comments: enquiry.comments,
    });

    // 4. Log Audit Event
    await logAuditEvent({
      action: 'CREATE',
      entity: 'ENQUIRY',
      entityId: enquiry.id,
      details: `New admission enquiry for ${enquiry.studentName} (${enquiry.applyingForGrade})`,
      request,
    });

    return new Response(JSON.stringify({ success: true, id: enquiry.id }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('[API:admissionEnquiry Error]', err);
    return new Response(JSON.stringify({ success: false, error: 'Internal server error while processing enquiry.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
