import { z } from 'zod';
import { isSafeHref } from './urlSafety';

// ── 1. Phone, Email & Safe URL Helpers ──────────────────────
const phoneRegex = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export const phoneSchema = z
  .string()
  .trim()
  .max(20, { message: 'Phone number is too long.' })
  .regex(phoneRegex, { message: 'Please enter a valid 10-digit Indian mobile number.' });

export const emailSchema = z
  .string()
  .trim()
  .max(254, { error: 'Email address must not exceed 254 characters.' })
  .pipe(z.email({ error: 'Please enter a valid email address.' }))
  .transform((val) => val.toLowerCase());

export const safeHrefSchema = z
  .string()
  .trim()
  .max(500, { message: 'URL must not exceed 500 characters.' })
  .refine((val) => isSafeHref(val), {
    message: 'URL must be a relative path (/...) or start with http:// or https://.',
  });

export const optionalSafeHrefSchema = z
  .union([safeHrefSchema, z.literal(''), z.null()])
  .optional()
  .transform((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null));

// ── 2. Admission Enquiry Schema ──────────────────────────────
export const admissionEnquirySchema = z.object({
  studentName: z
    .string()
    .trim()
    .min(2, { message: 'Student name must be at least 2 characters.' })
    .max(100, { message: 'Student name must not exceed 100 characters.' }),

  applyingForGrade: z.enum(
    [
      'Nursery',
      'LKG',
      'UKG',
      'Class I',
      'Class II',
      'Class III',
      'Class IV',
      'Class V',
      'Class VI',
      'Class VII',
      'Class VIII',
    ],
    {
      error: 'Please select a valid grade between Nursery and Class VIII.',
    }
  ),

  academicYear: z
    .string()
    .trim()
    .max(20, { message: 'Academic year must not exceed 20 characters.' })
    .default('2025-2026'),

  dateOfBirth: z.string().trim().max(30).optional().nullable(),

  gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),

  parentName: z
    .string()
    .trim()
    .min(2, { message: 'Parent or Guardian name must be at least 2 characters.' })
    .max(100),

  relationship: z.enum(['Father', 'Mother', 'Guardian', 'Other']).default('Father'),

  email: emailSchema,
  phone: phoneSchema,
  alternatePhone: z.string().trim().max(20).optional().nullable(),

  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).default('Jharkhand'),

  isHostelRequired: z
    .boolean()
    .or(z.string().transform((v) => v === 'true' || v === '1' || v === 'on'))
    .default(false),

  isTransportRequired: z
    .boolean()
    .or(z.string().transform((v) => v === 'true' || v === '1' || v === 'on'))
    .default(false),

  previousSchool: z.string().trim().max(150).optional().nullable(),
  comments: z.string().trim().max(1000).optional().nullable(),
  consentAccepted: z.literal(true, {
    message: 'You must acknowledge the privacy notice and consent to data processing.',
  }),
  guardianConfirmed: z.literal(true, {
    message: 'Parent or lawful guardian confirmation is required for minor student enquiries.',
  }),
  privacyNoticeVersion: z.string().trim().max(30).optional().nullable(),
  turnstileToken: z.string().trim().max(2048).optional().nullable(),
});

export type AdmissionEnquiryInput = z.infer<typeof admissionEnquirySchema>;

// ── 3. General Contact Message Schema ───────────────────────
export const contactMessageSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { message: 'Please enter your full name.' })
    .max(100),

  email: emailSchema,
  phone: phoneSchema,

  subject: z
    .string()
    .trim()
    .min(3, { message: 'Subject must be at least 3 characters.' })
    .max(150),

  message: z
    .string()
    .trim()
    .min(10, { message: 'Please enter a message of at least 10 characters.' })
    .max(2000),

  consentAccepted: z.literal(true, {
    message: 'You must acknowledge the privacy notice and consent to contact communication.',
  }),
  privacyNoticeVersion: z.string().trim().max(30).optional().nullable(),
  turnstileToken: z.string().trim().max(2048).optional().nullable(),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

// ── 4. Dedicated Facility Enquiry (Hostel / Transport) ──────
export const facilityEnquirySchema = z.object({
  facilityType: z.enum(['HOSTEL', 'TRANSPORT', 'GENERAL']),

  parentName: z
    .string()
    .trim()
    .min(2, { message: 'Parent name is required.' })
    .max(100),

  studentName: z
    .string()
    .trim()
    .min(2, { message: 'Student name is required.' })
    .max(100),

  grade: z
    .string()
    .trim()
    .min(1, { message: 'Please specify the student grade.' })
    .max(30),

  phone: phoneSchema,
  email: z
    .union([emailSchema, z.literal(''), z.null()])
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : '')),

  details: z
    .string()
    .trim()
    .min(5, {
      message:
        'Please provide brief details or specific requirements (pickup locality, boarding questions, etc.).',
    })
    .max(1000),

  consentAccepted: z.literal(true, {
    message: 'You must acknowledge the privacy notice and consent to enquiry processing.',
  }),
  guardianConfirmed: z.literal(true, {
    message: 'Parent or lawful guardian confirmation is required for student facility enquiries.',
  }),
  privacyNoticeVersion: z.string().trim().max(30).optional().nullable(),
  turnstileToken: z.string().trim().max(2048).optional().nullable(),
});

export type FacilityEnquiryInput = z.infer<typeof facilityEnquirySchema>;

// ── 4b. Unified Multi-Section Enquiry Schema ────────────────
export const ENQUIRY_SECTIONS = ['ADMISSION', 'HOSTEL', 'TRANSPORT', 'GENERAL'] as const;
export type EnquirySection = (typeof ENQUIRY_SECTIONS)[number];
export const enquirySectionSchema = z.enum(ENQUIRY_SECTIONS);

export const GRADE_OPTIONS = [
  'Nursery',
  'LKG',
  'UKG',
  'Class I',
  'Class II',
  'Class III',
  'Class IV',
  'Class V',
  'Class VI',
  'Class VII',
  'Class VIII',
] as const;

export const unifiedEnquirySchema = z
  .object({
    sections: z
      .array(enquirySectionSchema, {
        error: 'Please select at least one enquiry section.',
      })
      .min(1, { message: 'Please select at least one enquiry section.' })
      .max(4)
      .transform((arr) => Array.from(new Set(arr))),

    parentName: z
      .string()
      .trim()
      .min(2, { message: 'Parent, Guardian, or Contact name must be at least 2 characters.' })
      .max(100, { message: 'Name must not exceed 100 characters.' }),

    phone: phoneSchema,

    email: z
      .union([emailSchema, z.literal(''), z.null()])
      .optional()
      .transform((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : '')),

    relationship: z.enum(['Father', 'Mother', 'Guardian', 'Other']).default('Father'),
    city: z.string().trim().max(100).optional().nullable(),
    state: z.string().trim().max(100).default('Jharkhand'),

    studentName: z.string().trim().max(100).optional().nullable(),
    grade: z.enum(GRADE_OPTIONS).default('Class I'),
    academicYear: z.string().trim().max(20).default('2025-2026'),
    dateOfBirth: z.string().trim().max(30).optional().nullable(),
    gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),
    previousSchool: z.string().trim().max(150).optional().nullable(),

    comments: z.string().trim().max(1000).optional().nullable(),
    hostelDetails: z.string().trim().max(1000).optional().nullable(),
    transportDetails: z.string().trim().max(1000).optional().nullable(),
    subject: z.string().trim().max(150).optional().nullable(),
    message: z.string().trim().max(2000).optional().nullable(),

    consentAccepted: z.literal(true, {
      message: 'You must acknowledge the privacy notice and consent to enquiry processing.',
    }),
    guardianConfirmed: z.boolean().default(false),
    privacyNoticeVersion: z.string().trim().max(30).optional().nullable(),
    turnstileToken: z.string().trim().max(2048).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasAdmission = data.sections.includes('ADMISSION');
    const hasHostel = data.sections.includes('HOSTEL');
    const hasTransport = data.sections.includes('TRANSPORT');
    const hasGeneral = data.sections.includes('GENERAL');
    const hasStudentSection = hasAdmission || hasHostel || hasTransport;

    if (hasStudentSection) {
      if (!data.studentName || data.studentName.trim().length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['studentName'],
          message: 'Student full name must be at least 2 characters.',
        });
      }
      if (!data.guardianConfirmed) {
        ctx.addIssue({
          code: 'custom',
          path: ['guardianConfirmed'],
          message: 'Parent or lawful guardian confirmation is required for student enquiries.',
        });
      }
    }

    if ((hasAdmission || hasGeneral) && !data.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'Please enter a valid email address.',
      });
    }

    if (hasHostel && (!data.hostelDetails || data.hostelDetails.trim().length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['hostelDetails'],
        message:
          'Please share your boarding requirements or village/block (at least 5 characters).',
      });
    }

    if (hasTransport && (!data.transportDetails || data.transportDetails.trim().length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['transportDetails'],
        message:
          'Please specify your village, locality, or pickup landmark (at least 5 characters).',
      });
    }

    if (hasGeneral) {
      if (!data.subject || data.subject.trim().length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['subject'],
          message: 'Subject must be at least 3 characters.',
        });
      }
      if (!data.message || data.message.trim().length < 10) {
        ctx.addIssue({
          code: 'custom',
          path: ['message'],
          message: 'Please enter a message of at least 10 characters.',
        });
      }
    }
  });

export type UnifiedEnquiryInput = z.infer<typeof unifiedEnquirySchema>;

// ── 5. Admin Authentication, Password & MFA Schemas ─────────
export const strongPasswordSchema = z
  .string()
  .min(12, { message: 'Password must be at least 12 characters long.' })
  .max(128, { message: 'Password must not exceed 128 characters.' })
  .regex(/[A-Z]/, { message: 'Password must include at least one uppercase letter.' })
  .regex(/[a-z]/, { message: 'Password must include at least one lowercase letter.' })
  .regex(/\d/, { message: 'Password must include at least one digit.' })
  .regex(/[^A-Za-z0-9]/, { message: 'Password must include at least one special character.' });

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(6, { message: 'Password must be at least 6 characters.' })
    .max(128, { message: 'Password is too long.' }),
  turnstileToken: z.string().trim().max(2048).optional().nullable(),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, { message: 'Current password is required.' }).max(128),
  newPassword: strongPasswordSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  turnstileToken: z.string().trim().max(2048).optional().nullable(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, { message: 'Invalid password reset token.' }).max(128),
  newPassword: strongPasswordSchema,
});

export const mfaTotpConfirmSchema = z.object({
  setupToken: z.string().trim().min(16).max(256),
  code: z.string().trim().regex(/^\d{6}$/, { message: 'Enter the 6-digit authenticator code.' }),
});

export const mfaVerifySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  method: z.enum(['totp', 'recovery']).default('totp'),
  code: z.string().trim().min(6).max(32),
});

export const mfaReauthSchema = z.object({
  currentPassword: z.string().min(1, { message: 'Current password is required to verify identity.' }).max(128),
  totpCode: z.string().trim().regex(/^\d{6}$/).optional().nullable(),
});

export const passkeyRegisterOptionsSchema = z.object({
  currentPassword: z.string().min(1, { message: 'Current password is required.' }).max(128),
});

export const passkeyRegisterVerifySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  friendlyName: z.string().trim().min(2).max(60).default('Admin Passkey'),
  response: z.record(z.string(), z.unknown()),
});

export const passkeyAuthOptionsSchema = z.object({
  email: emailSchema.optional().or(z.literal('')),
});

export const passkeyAuthVerifySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  response: z.record(z.string(), z.unknown()),
});

export const adminUserCreateSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'STAFF']).default('STAFF'),
  password: strongPasswordSchema,
  currentPassword: z.string().min(1).max(128).optional(),
});

export const adminUserUpdateSchema = z.object({
  id: z.uuid(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'STAFF']).optional(),
  isActive: z.boolean().optional(),
  fullName: z.string().trim().min(2).max(100).optional(),
  resetMfa: z.boolean().optional(),
  currentPassword: z.string().min(1).max(128).optional(),
});

// ── 6. Enquiry Status Update Schema ─────────────────────────
export const ADMISSION_STATUSES = ['NEW', 'CONTACTED', 'IN_REVIEW', 'ENROLLED', 'CLOSED'] as const;
export const CONTACT_STATUSES = ['NEW', 'READ', 'REPLIED', 'ARCHIVED'] as const;
export const FACILITY_STATUSES = ['NEW', 'CONTACTED', 'RESOLVED'] as const;

export const enquiryPatchSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.uuid(),
    type: z.literal('admission'),
    status: z.enum(ADMISSION_STATUSES),
    notes: z.string().trim().max(2000).optional().nullable(),
  }),
  z.object({
    id: z.uuid(),
    type: z.literal('contact'),
    status: z.enum(CONTACT_STATUSES),
    notes: z.string().trim().max(2000).optional().nullable(),
  }),
  z.object({
    id: z.uuid(),
    type: z.literal('facility'),
    status: z.enum(FACILITY_STATUSES),
    notes: z.string().trim().max(2000).optional().nullable(),
  }),
]);

// ── 7. Bus Route & Stops Schema ─────────────────────────────
export const busStopSchema = z.object({
  stopName: z.string().trim().min(2).max(120),
  pickupTime: z.string().trim().max(30).optional().nullable(),
  dropTime: z.string().trim().max(30).optional().nullable(),
  stopOrder: z.coerce.number().int().min(0).max(200).default(0),
  monthlyFee: z.string().trim().max(40).optional().nullable(),
  landmark: z.string().trim().max(150).optional().nullable(),
});

export const busRouteSchema = z.object({
  id: z.uuid().optional(),
  routeNumber: z.string().trim().min(1, { message: 'Route number is required.' }).max(30),
  routeName: z.string().trim().min(3, { message: 'Route name is required.' }).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  driverName: z.string().trim().max(100).optional().nullable(),
  driverPhone: z
    .union([
      z.string().trim().max(20).regex(/^[+\d\s-]{7,20}$/, { message: 'Invalid driver phone format.' }),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)),
  vehicleNumber: z.string().trim().max(30).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(120).default(40),
  morningStartTime: z.string().trim().max(30).optional().nullable(),
  eveningDropTime: z.string().trim().max(30).optional().nullable(),
  isActive: z.boolean().default(true),
  stops: z.array(busStopSchema).max(50).optional(),
});

export type BusRouteInput = z.infer<typeof busRouteSchema>;

// ── 8. Public Document Schema ───────────────────────────────
export const DOCUMENT_CATEGORIES = [
  'AFFILIATION',
  'SOCIETY',
  'NOC',
  'BUILDING_SAFETY',
  'FIRE_SAFETY',
  'DEO_CERTIFICATE',
  'WATER_HEALTH',
  'FEE_STRUCTURE',
  'CALENDAR',
  'STAFF_LIST',
  'ENROLMENT',
  'ACADEMIC_RESULTS',
  'LEGAL',
  'SAFETY',
  'ACADEMIC',
  'FINANCE',
] as const;

export const publicDocumentSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(3, { message: 'Document title is required.' }).max(200),
  category: z.enum(DOCUMENT_CATEGORIES),
  fileUrl: optionalSafeHrefSchema,
  documentNumber: z.string().trim().max(120).optional().nullable(),
  issuingAuthority: z.string().trim().max(150).optional().nullable(),
  isVerified: z.boolean().default(false),
  isPublished: z.boolean().default(false),
});

export type PublicDocumentInput = z.infer<typeof publicDocumentSchema>;

// ── 10. School Settings Schema ──────────────────────────────
export const schoolSettingsSchema = z.object({
  schoolName: z.string().trim().min(2).max(120),
  hindiName: z.string().trim().min(2).max(120),
  tagLine: z.string().trim().min(2).max(160),
  affiliationStatus: z.string().trim().min(2).max(200),
  addressLine1: z.string().trim().min(2).max(120),
  addressLine2: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, { message: 'Pincode must be 6 digits.' }),
  primaryPhone: z.string().trim().min(7).max(25),
  secondaryPhone: z.string().trim().min(7).max(25),
  email: emailSchema,
  principalEmail: emailSchema,
  admissionsEmail: emailSchema,
  officeHours: z.string().trim().min(3).max(120),
  academicSession: z.string().trim().min(4).max(30),
  activeGrades: z.string().trim().min(3).max(100),
  whatsappNumber: z.string().trim().min(7).max(25),
  mapEmbedUrl: optionalSafeHrefSchema,
  facebookUrl: optionalSafeHrefSchema,
  youtubeUrl: optionalSafeHrefSchema,
  instagramUrl: optionalSafeHrefSchema,
});
