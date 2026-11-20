import { z } from 'zod';

// ── 1. Phone & Email Helpers ────────────────────────────────
const phoneRegex = /^(?:\+91|91|0)?[6-9]\d{9}$/;

export const phoneSchema = z
  .string()
  .trim()
  .regex(phoneRegex, { message: 'Please enter a valid 10-digit Indian mobile number.' });

export const emailSchema = z
  .string()
  .trim()
  .email({ message: 'Please enter a valid email address.' })
  .toLowerCase();

// ── 2. Admission Enquiry Schema ──────────────────────────────
export const admissionEnquirySchema = z.object({
  studentName: z
    .string()
    .trim()
    .min(2, { message: 'Student name must be at least 2 characters.' })
    .max(100, { message: 'Student name must not exceed 100 characters.' }),
  
  applyingForGrade: z.enum([
    'Nursery', 'LKG', 'UKG',
    'Class I', 'Class II', 'Class III', 'Class IV', 'Class V',
    'Class VI', 'Class VII', 'Class VIII'
  ], {
    errorMap: () => ({ message: 'Please select a valid grade between Nursery and Class VIII.' })
  }),

  academicYear: z
    .string()
    .default('2025-2026'),

  dateOfBirth: z
    .string()
    .optional()
    .nullable(),

  gender: z
    .enum(['Male', 'Female', 'Other'])
    .optional()
    .nullable(),

  parentName: z
    .string()
    .trim()
    .min(2, { message: 'Parent or Guardian name must be at least 2 characters.' })
    .max(100),

  relationship: z
    .enum(['Father', 'Mother', 'Guardian', 'Other'])
    .default('Father'),

  email: emailSchema,
  phone: phoneSchema,
  alternatePhone: z.string().trim().optional().nullable(),

  city: z.string().trim().optional().nullable(),
  state: z.string().trim().default('Jharkhand'),

  isHostelRequired: z
    .boolean()
    .or(z.string().transform(v => v === 'true' || v === '1' || v === 'on'))
    .default(false),

  isTransportRequired: z
    .boolean()
    .or(z.string().transform(v => v === 'true' || v === '1' || v === 'on'))
    .default(false),

  previousSchool: z.string().trim().optional().nullable(),
  comments: z.string().trim().max(1000).optional().nullable(),
  turnstileToken: z.string().optional().nullable(),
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

  turnstileToken: z.string().optional().nullable(),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

// ── 4. Dedicated Facility Enquiry (Hostel / Transport) ──────
export const facilityEnquirySchema = z.object({
  facilityType: z.enum(['HOSTEL', 'TRANSPORT', 'GENERAL']),

  parentName: z
    .string()
    .trim()
    .min(2, { message: 'Parent name is required.' }),

  studentName: z
    .string()
    .trim()
    .min(2, { message: 'Student name is required.' }),

  grade: z
    .string()
    .trim()
    .min(1, { message: 'Please specify the student grade.' }),

  phone: phoneSchema,
  email: z.string().trim().email().optional().or(z.literal('')),

  details: z
    .string()
    .trim()
    .min(5, { message: 'Please provide brief details or specific requirements (pickup locality, boarding questions, etc.).' })
    .max(1000),

  turnstileToken: z.string().optional().nullable(),
});

export type FacilityEnquiryInput = z.infer<typeof facilityEnquirySchema>;

// ── 5. Admin Authentication Schema ──────────────────────────
export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(6, { message: 'Password must be at least 6 characters.' }),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

// ── 6. Bus Route & Stops Schema ─────────────────────────────
export const busStopSchema = z.object({
  stopName: z.string().trim().min(2),
  pickupTime: z.string().trim().optional(),
  dropTime: z.string().trim().optional(),
  stopOrder: z.number().int().default(0),
  monthlyFee: z.string().trim().optional(),
  landmark: z.string().trim().optional(),
});

export const busRouteSchema = z.object({
  routeNumber: z.string().trim().min(1, { message: 'Route number is required.' }),
  routeName: z.string().trim().min(3, { message: 'Route name is required.' }),
  description: z.string().trim().optional(),
  driverName: z.string().trim().optional(),
  driverPhone: z.string().trim().optional(),
  vehicleNumber: z.string().trim().optional(),
  capacity: z.number().int().positive().default(40),
  morningStartTime: z.string().trim().optional(),
  eveningDropTime: z.string().trim().optional(),
  isActive: z.boolean().default(true),
  stops: z.array(busStopSchema).optional(),
});

export type BusRouteInput = z.infer<typeof busRouteSchema>;

// ── 7. News Post Schema ─────────────────────────────────────
export const newsPostSchema = z.object({
  title: z.string().trim().min(5),
  slug: z.string().trim().min(3),
  summary: z.string().trim().min(10),
  content: z.string().trim().min(20),
  category: z.enum(['ACADEMIC', 'EVENT', 'SPORTS', 'ACHIEVEMENT', 'GENERAL']).default('GENERAL'),
  featuredImage: z.string().optional(),
  isPublished: z.boolean().default(false),
});

export type NewsPostInput = z.infer<typeof newsPostSchema>;

// ── 8. Notice Schema ────────────────────────────────────────
export const noticeSchema = z.object({
  title: z.string().trim().min(5),
  slug: z.string().trim().min(3),
  circularNumber: z.string().trim().optional(),
  targetAudience: z.enum(['ALL', 'PARENTS', 'STUDENTS', 'STAFF']).default('ALL'),
  category: z.enum(['ACADEMIC', 'EXAM', 'HOLIDAY', 'ADMINISTRATIVE']).default('ACADEMIC'),
  fileUrl: z.string().optional(),
  isImportant: z.boolean().default(false),
  isPublished: z.boolean().default(true),
});

export type NoticeInput = z.infer<typeof noticeSchema>;

// ── 9. Public Document Schema ───────────────────────────────
export const publicDocumentSchema = z.object({
  title: z.string().trim().min(3),
  category: z.string().min(2),
  fileUrl: z.string().optional(),
  documentNumber: z.string().trim().optional(),
  issuingAuthority: z.string().trim().optional(),
  isVerified: z.boolean().default(false),
  isPublished: z.boolean().default(false),
});

export type PublicDocumentInput = z.infer<typeof publicDocumentSchema>;
