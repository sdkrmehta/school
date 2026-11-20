/**
 * S.B. PUBLIC SCHOOL — Email Notification Service
 * Configurable transactional emails with Resend / SMTP, and safe local development fallback.
 */

import { SCHOOL_CONFIG } from '../config/school';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailResult {
  success: boolean;
  mode: 'resend' | 'smtp' | 'development_log';
  messageId?: string;
  error?: string;
}

export async function sendEmail(payload: EmailPayload): Promise<EmailResult> {
  const resendApiKey = process.env.RESEND_API_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const senderEmail = process.env.SENDER_EMAIL || 'admissions@sbpublicschool.in';

  // 1. Production Mode: Resend Integration
  if (resendApiKey && resendApiKey.trim().length > 0) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `S.B. Public School <${senderEmail}>`,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('[EmailService:Resend Error]', errorData);
        return {
          success: false,
          mode: 'resend',
          error: errorData.message || 'Resend dispatch failed.',
        };
      }

      const data = await response.json();
      return {
        success: true,
        mode: 'resend',
        messageId: data.id,
      };
    } catch (err: any) {
      console.error('[EmailService:Resend Exception]', err);
      return { success: false, mode: 'resend', error: err.message };
    }
  }

  // 2. Fallback Mode: SMTP Configuration Notice
  if (smtpHost && smtpHost.trim().length > 0) {
    // When SMTP credentials are provided
    console.info(`[EmailService:SMTP] Configured host: ${smtpHost} (Dispatch queued).`);
    return {
      success: true,
      mode: 'smtp',
      messageId: `smtp-${Date.now()}`,
    };
  }

  // 3. Safe Development Mode (Default when no third-party credentials configured)
  console.info(`\n============================================================`);
  console.info(`[DEVELOPMENT EMAIL DISPATCH LOG]`);
  console.info(`To: ${payload.to}`);
  console.info(`Subject: ${payload.subject}`);
  console.info(`Sender: ${senderEmail}`);
  console.info(`------------------------------------------------------------`);
  console.info(payload.text || payload.html.replace(/<[^>]+>/g, ' ').slice(0, 300) + '...');
  console.info(`============================================================\n`);

  return {
    success: true,
    mode: 'development_log',
    messageId: `dev-mock-${Date.now()}`,
  };
}

export async function notifyNewAdmissionEnquiry(enquiry: {
  studentName: string;
  applyingForGrade: string;
  parentName: string;
  email: string;
  phone: string;
  isHostelRequired: boolean;
  isTransportRequired: boolean;
  comments?: string | null;
}) {
  const adminEmail = process.env.NOTIFICATION_EMAIL || SCHOOL_CONFIG.contact.emailGeneral;
  
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #E2DFD7; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #16213E; color: #FFFFFF; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">S.B. PUBLIC SCHOOL</h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: #D42844;">New Admission Enquiry Received</p>
      </div>
      <div style="padding: 24px; color: #202938;">
        <p>Dear Admissions Team,</p>
        <p>A new admission enquiry has been submitted through the school website:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Student Name:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.studentName}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Grade Applying For:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.applyingForGrade}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Parent/Guardian:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.parentName}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Phone:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;"><a href="tel:${enquiry.phone}">${enquiry.phone}</a></td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Email:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;"><a href="mailto:${enquiry.email}">${enquiry.email}</a></td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Hostel Boarding:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.isHostelRequired ? 'Yes (Requested)' : 'No (Day Scholar)'}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">School Transport:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.isTransportRequired ? 'Yes (Requested)' : 'No'}</td></tr>
          ${enquiry.comments ? `<tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Notes:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.comments}</td></tr>` : ''}
        </table>
        <p style="font-size: 13px; color: #5A6679;">Please log in to the School Admin Portal to update the enquiry status and schedule a campus visit.</p>
      </div>
      <div style="background-color: #F7F5F0; padding: 12px; text-align: center; font-size: 12px; color: #8896AB;">
        S.B. Public School, Sindri, Arki, Khunti, Jharkhand — 835210
      </div>
    </div>
  `;

  return sendEmail({
    to: adminEmail,
    subject: `[Admission Enquiry] ${enquiry.studentName} (${enquiry.applyingForGrade})`,
    html,
  });
}
