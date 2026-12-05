/**
 * S.B. PUBLIC SCHOOL — Email Notification Service
 * Transactional emails via Resend with HTML escaping, timeouts, and PII-safe production logging.
 */

import { SCHOOL_CONFIG } from '../config/school';
import { getEnvVar, isProductionRuntime } from '../lib/runtimeEnv';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailResult {
  success: boolean;
  mode: 'resend' | 'smtp_unimplemented' | 'development_log' | 'unconfigured';
  messageId?: string;
  error?: string;
}

export function escapeHtml(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSubject(input: string): string {
  return String(input).replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
}

function resolveNotificationRecipient(): string {
  return (
    getEnvVar('NOTIFICATION_EMAIL')?.trim() ||
    getEnvVar('ADMIN_NOTIFICATION_EMAIL')?.trim() ||
    SCHOOL_CONFIG.contact.emailGeneral
  );
}

function resolveSenderEmail(): string {
  return (
    getEnvVar('SENDER_EMAIL')?.trim() ||
    getEnvVar('SMTP_FROM')?.trim() ||
    'admissions@sbpublicschool.in'
  );
}

export async function sendEmail(payload: EmailPayload): Promise<EmailResult> {
  const resendApiKey = getEnvVar('RESEND_API_KEY')?.trim();
  const smtpHost = getEnvVar('SMTP_HOST')?.trim();
  const senderEmail = resolveSenderEmail();
  const safeSubject = sanitizeSubject(payload.subject);

  // 1. Production Mode: Resend Integration
  if (resendApiKey && resendApiKey.length > 0) {
    const fromHeader = senderEmail.includes('<')
      ? senderEmail
      : `S.B. Public School <${senderEmail}>`;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromHeader,
            to: [payload.to],
            subject: safeSubject,
            html: payload.html,
            text: payload.text,
          }),
          signal: AbortSignal.timeout(8000),
        });

        if (response.ok) {
          const data = (await response.json()) as { id?: string };
          return {
            success: true,
            mode: 'resend',
            messageId: data.id,
          };
        }

        const errorBody = await response.text();
        if (response.status >= 500 && attempt === 0) {
          continue;
        }

        console.error(`[EmailService:Resend Error] HTTP ${response.status}`);
        return {
          success: false,
          mode: 'resend',
          error: `Resend dispatch failed (${response.status}): ${errorBody.slice(0, 200)}`,
        };
      } catch (err: any) {
        if (attempt === 0) continue;
        console.error('[EmailService:Resend Exception]', err?.name || 'Error');
        return { success: false, mode: 'resend', error: 'Email delivery timed out or failed.' };
      }
    }
  }

  // 2. Honest SMTP check (do not falsely report success without an SMTP client)
  if (smtpHost && smtpHost.length > 0) {
    console.warn(
      '[EmailService] SMTP_HOST is configured, but native SMTP client transport is not installed. Configure RESEND_API_KEY for live delivery.'
    );
    return {
      success: false,
      mode: 'smtp_unimplemented',
      error: 'Direct SMTP transport is not configured in this build; use RESEND_API_KEY.',
    };
  }

  // 3. Production safety: never print PII to stdout in production
  if (isProductionRuntime()) {
    console.warn('[EmailService] No email provider configured in production; email skipped.');
    return {
      success: false,
      mode: 'unconfigured',
      error: 'Email provider not configured in production.',
    };
  }

  // 4. Local Development Mode (Redacted preview in dev logs)
  console.info(`\n============================================================`);
  console.info(`[DEV EMAIL LOG] Subject: ${safeSubject}`);
  console.info(`To: ${payload.to} | Sender: ${senderEmail}`);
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
  const adminEmail = resolveNotificationRecipient();
  const sName = escapeHtml(enquiry.studentName);
  const sGrade = escapeHtml(enquiry.applyingForGrade);
  const pName = escapeHtml(enquiry.parentName);
  const pPhone = escapeHtml(enquiry.phone);
  const pEmail = escapeHtml(enquiry.email);
  const sComments = escapeHtml(enquiry.comments);

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #E2DFD7; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #16213E; color: #FFFFFF; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">S.B. PUBLIC SCHOOL</h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: #FCA5A5;">New Admission Enquiry Received</p>
      </div>
      <div style="padding: 24px; color: #202938;">
        <p>Dear Admissions Team,</p>
        <p>A new admission enquiry has been submitted through the school website:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Student Name:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${sName}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Grade Applying For:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${sGrade}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Parent/Guardian:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${pName}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Phone:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${pPhone}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Email:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${pEmail}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Hostel Boarding:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.isHostelRequired ? 'Yes (Requested)' : 'No (Day Scholar)'}</td></tr>
          <tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">School Transport:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${enquiry.isTransportRequired ? 'Yes (Requested)' : 'No'}</td></tr>
          ${sComments ? `<tr><td style="padding: 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Notes:</td><td style="padding: 8px; border-bottom: 1px solid #ECEAE4;">${sComments}</td></tr>` : ''}
        </table>
        <p style="font-size: 13px; color: #5A6679;">Please log in to the School Admin Portal to update the enquiry status and schedule a campus visit.</p>
      </div>
      <div style="background-color: #F7F5F0; padding: 12px; text-align: center; font-size: 12px; color: #566376;">
        S.B. Public School, Sindri, Arki, Khunti, Jharkhand — ${SCHOOL_CONFIG.address.pincode}
      </div>
    </div>
  `;

  return sendEmail({
    to: adminEmail,
    subject: `[Admission Enquiry] ${enquiry.studentName} (${enquiry.applyingForGrade})`,
    html,
  });
}

export async function notifyNewContactMessage(msg: {
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}) {
  const adminEmail = resolveNotificationRecipient();
  return sendEmail({
    to: adminEmail,
    subject: `[Contact Enquiry] ${msg.subject} - from ${msg.fullName}`,
    html: `
      <h3>New Contact Message Received</h3>
      <p><strong>From:</strong> ${escapeHtml(msg.fullName)} (&lt;${escapeHtml(msg.email)}&gt;)</p>
      <p><strong>Phone:</strong> ${escapeHtml(msg.phone)}</p>
      <p><strong>Subject:</strong> ${escapeHtml(msg.subject)}</p>
      <p><strong>Message:</strong></p>
      <blockquote style="background:#f7f5f0; padding:12px; border-left:4px solid #16213e;">${escapeHtml(msg.message)}</blockquote>
    `,
  });
}

export async function notifyNewFacilityEnquiry(enquiry: {
  facilityType: 'HOSTEL' | 'TRANSPORT';
  studentName: string;
  grade: string;
  parentName: string;
  phone: string;
  email?: string | null;
  details: string;
}) {
  const adminEmail = resolveNotificationRecipient();
  const isHostel = enquiry.facilityType === 'HOSTEL';
  const label = isHostel ? 'Hostel Boarding Enquiry' : 'Transportation / Bus Route Enquiry';
  const subjectPrefix = isHostel ? '[Hostel Boarding Enquiry]' : '[Transportation Enquiry]';

  return sendEmail({
    to: adminEmail,
    subject: `${subjectPrefix} ${enquiry.studentName} (${enquiry.grade})`,
    html: `
      <h3>New ${label}</h3>
      <p><strong>Student:</strong> ${escapeHtml(enquiry.studentName)} (${escapeHtml(enquiry.grade)})</p>
      <p><strong>Parent:</strong> ${escapeHtml(enquiry.parentName)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(enquiry.phone)}</p>
      ${enquiry.email ? `<p><strong>Email:</strong> ${escapeHtml(enquiry.email)}</p>` : ''}
      <p><strong>${isHostel ? 'Details / Location' : 'Pickup Landmark / Area'}:</strong> ${escapeHtml(enquiry.details)}</p>
    `,
  });
}

export async function notifyNewUnifiedEnquiry(enquiry: {
  referenceId: string;
  sections: Array<'ADMISSION' | 'HOSTEL' | 'TRANSPORT' | 'GENERAL'>;
  parentName: string;
  phone: string;
  email?: string | null;
  studentName?: string | null;
  grade?: string | null;
  comments?: string | null;
  hostelDetails?: string | null;
  transportDetails?: string | null;
  subject?: string | null;
  message?: string | null;
}) {
  const adminEmail = resolveNotificationRecipient();
  const sectionLabels: Record<'ADMISSION' | 'HOSTEL' | 'TRANSPORT' | 'GENERAL', string> = {
    ADMISSION: 'Admissions',
    HOSTEL: 'Hostel Boarding',
    TRANSPORT: 'School Bus Transport',
    GENERAL: 'General / Campus Visit',
  };
  const activeLabels = enquiry.sections.map((s) => sectionLabels[s]).join(', ');

  return sendEmail({
    to: adminEmail,
    subject: `[School Enquiry ${enquiry.referenceId}] ${activeLabels} — ${enquiry.parentName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #E2DFD7; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #16213E; color: #FFFFFF; padding: 18px; text-align: center;">
          <h2 style="margin: 0; font-size: 18px;">S.B. PUBLIC SCHOOL — School Enquiry (${escapeHtml(enquiry.referenceId)})</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: #FDE68A;">Sections: ${escapeHtml(activeLabels)}</p>
        </div>
        <div style="padding: 20px; color: #202938;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Contact / Guardian:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.parentName)}</td></tr>
            <tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Mobile:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.phone)}</td></tr>
            ${enquiry.email ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Email:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.email)}</td></tr>` : ''}
            ${enquiry.studentName ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Student:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.studentName)} (${escapeHtml(enquiry.grade || '')})</td></tr>` : ''}
            ${enquiry.comments ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Admission Notes:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.comments)}</td></tr>` : ''}
            ${enquiry.hostelDetails ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Hostel Needs:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.hostelDetails)}</td></tr>` : ''}
            ${enquiry.transportDetails ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Bus Route / Stop:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.transportDetails)}</td></tr>` : ''}
            ${enquiry.subject ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Subject:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.subject)}</td></tr>` : ''}
            ${enquiry.message ? `<tr><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4; font-weight: bold;">Message:</td><td style="padding: 6px 8px; border-bottom: 1px solid #ECEAE4;">${escapeHtml(enquiry.message)}</td></tr>` : ''}
          </table>
        </div>
      </div>
    `,
  });
}

type TestEmailCaptureCallback = (payload: EmailPayload & { resetUrl?: string }) => void;

const globalEmailState = globalThis as unknown as {
  __sbTestEmailCapture?: TestEmailCaptureCallback;
};

export function setTestEmailCapture(cb: TestEmailCaptureCallback | undefined): void {
  if (getEnvVar('NODE_ENV') === 'test' || Boolean(typeof process !== 'undefined' && process.env?.VITEST)) {
    globalEmailState.__sbTestEmailCapture = cb;
  }
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<EmailResult> {
  const payload: EmailPayload = {
    to: params.toEmail,
    subject: 'S.B. Public School Admin — Password Reset Request',
    html: `
      <h3>Administrator Password Reset</h3>
      <p>Hello ${escapeHtml(params.fullName)},</p>
      <p>A password reset was requested for your S.B. Public School administrator account.</p>
      <p>This single-use link expires in ${params.expiresMinutes} minutes:</p>
      <p><a href="${escapeHtml(params.resetUrl)}">Reset Administrator Password</a></p>
      <p>If you did not request this reset, you can safely ignore this email and consider rotating your credentials.</p>
    `,
    text: `Hello ${params.fullName},\nUse this single-use link (expires in ${params.expiresMinutes} minutes) to reset your S.B. Public School admin password:\n${params.resetUrl}\nIf you did not request this reset, ignore this email.`,
  };

  if (
    globalEmailState.__sbTestEmailCapture &&
    (getEnvVar('NODE_ENV') === 'test' || Boolean(typeof process !== 'undefined' && process.env?.VITEST))
  ) {
    globalEmailState.__sbTestEmailCapture({ ...payload, resetUrl: params.resetUrl });
    return { success: true, mode: 'development_log', messageId: 'test-captured' };
  }

  // Never log raw password reset URLs/tokens to console logs in dev/prod
  const resendApiKey = getEnvVar('RESEND_API_KEY')?.trim();
  const smtpHost = getEnvVar('SMTP_HOST')?.trim();
  if (!resendApiKey && !smtpHost) {
    console.info('[EmailService] Password reset requested; email provider not configured (reset token suppressed from logs).');
    return { success: true, mode: 'development_log' };
  }

  return sendEmail(payload);
}
