import prisma from '../db/prisma';
import { getEnvVar } from '../lib/runtimeEnv';
import { computeBlindIndex, hashIpForPrivacy } from './cryptoService';
import { getAuditLogRetentionDays, pruneExpiredAuditLogs } from './auditService';

/**
 * Privacy Consent & Data Retention Service (DPDP Act 2023 Alignment)
 * - Records explicit, non-preselected parent/guardian consent with notice version & purpose.
 * - Computes retention deadlines cleanly and executes secure data erasure / pruning.
 */

export const PRIVACY_NOTICE_VERSION = '2026-12-v1';

export const CONSENT_PURPOSES = {
  ADMISSION:
    'Processing student and parent/guardian admission enquiry details for admission communication and assessment.',
  CONTACT:
    'Processing contact details and message content strictly to respond to the submitted enquiry.',
  HOSTEL:
    'Processing student and parent/guardian residential boarding enquiry details for hostel capacity review.',
  TRANSPORT:
    'Processing student and parent/guardian school transport enquiry details for route planning and response.',
} as const;

export type ConsentFormType = keyof typeof CONSENT_PURPOSES;

function parsePositiveDays(envKey: string, fallbackDays: number): number {
  const val = Number.parseInt(getEnvVar(envKey) || '', 10);
  if (!Number.isFinite(val) || val < 30) return fallbackDays;
  return Math.min(val, 3650);
}

export function getRetentionDaysForForm(formType: ConsentFormType): number {
  if (formType === 'ADMISSION') {
    return parsePositiveDays('RETENTION_DAYS_ADMISSION', 730); // 24 months
  }
  if (formType === 'CONTACT') {
    return parsePositiveDays('RETENTION_DAYS_CONTACT', 365); // 12 months
  }
  return parsePositiveDays('RETENTION_DAYS_FACILITY', 365); // 12 months
}

export function calculateRetentionExpiry(formType: ConsentFormType, fromDate = new Date()): Date {
  const days = getRetentionDaysForForm(formType);
  return new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000);
}

export async function recordEnquiryConsent(params: {
  formType: ConsentFormType;
  entityType: 'ADMISSION_ENQUIRY' | 'CONTACT_MESSAGE' | 'FACILITY_ENQUIRY';
  entityId: string;
  consentGiven: boolean;
  guardianConfirmed: boolean;
  noticeVersion?: string;
  email?: string | null;
  phone?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const now = new Date();
  const retentionExpiresAt = calculateRetentionExpiry(params.formType, now);
  const noticeVersion = params.noticeVersion || PRIVACY_NOTICE_VERSION;

  const [principalEmailHash, principalPhoneHash, ipAddressHash] = await Promise.all([
    computeBlindIndex(params.email, 'email'),
    computeBlindIndex(params.phone, 'phone'),
    hashIpForPrivacy(params.ipAddress),
  ]);

  const record = await prisma.consentRecord.create({
    data: {
      formType: params.formType,
      entityType: params.entityType,
      entityId: params.entityId,
      noticeVersion,
      purposeSummary: CONSENT_PURPOSES[params.formType],
      consentGiven: params.consentGiven,
      guardianConfirmed: params.guardianConfirmed,
      principalEmailHash,
      principalPhoneHash,
      ipAddressHash,
      userAgentSummary: params.userAgent ? params.userAgent.slice(0, 120) : null,
      consentedAt: now,
      retentionExpiresAt,
    },
  });

  return {
    consentRecordId: record.id,
    noticeVersion,
    consentedAt: now,
    retentionExpiresAt,
  };
}

export async function erasePersonalRecordById(
  entityType: 'ADMISSION_ENQUIRY' | 'CONTACT_MESSAGE' | 'FACILITY_ENQUIRY',
  entityId: string,
  reason = 'ADMIN_ERASURE'
): Promise<boolean> {
  const now = new Date();
  let deletedCount = 0;

  if (entityType === 'ADMISSION_ENQUIRY') {
    const res = await prisma.admissionEnquiry.deleteMany({ where: { id: entityId } });
    deletedCount = res.count;
  } else if (entityType === 'CONTACT_MESSAGE') {
    const res = await prisma.contactMessage.deleteMany({ where: { id: entityId } });
    deletedCount = res.count;
  } else if (entityType === 'FACILITY_ENQUIRY') {
    const res = await prisma.facilityEnquiry.deleteMany({ where: { id: entityId } });
    deletedCount = res.count;
  }

  if (deletedCount > 0) {
    await prisma.consentRecord.updateMany({
      where: { entityType, entityId, withdrawnAt: null },
      data: { withdrawnAt: now, withdrawnReason: reason.slice(0, 120) },
    });
  }

  return deletedCount > 0;
}

export interface PurgeSummary {
  admissionsDeleted: number;
  contactsDeleted: number;
  facilitiesDeleted: number;
  expiredSessionsDeleted: number;
  expiredChallengesDeleted: number;
  expiredResetTokensDeleted: number;
  expiredRateBucketsDeleted: number;
  expiredAuditLogsDeleted: number;
  auditRetentionDays: number;
}

export async function purgeExpiredData(): Promise<PurgeSummary> {
  const now = new Date();

  const [
    admissions,
    contacts,
    facilities,
    sessions,
    challenges,
    resets,
    rateBuckets,
    auditLogs,
  ] = await Promise.all([
    prisma.admissionEnquiry.deleteMany({
      where: { retentionExpiresAt: { not: null, lt: now } },
    }),
    prisma.contactMessage.deleteMany({
      where: { retentionExpiresAt: { not: null, lt: now } },
    }),
    prisma.facilityEnquiry.deleteMany({
      where: { retentionExpiresAt: { not: null, lt: now } },
    }),
    prisma.adminSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: now } },
          { revokedAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
        ],
      },
    }),
    prisma.mfaChallenge.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.rateLimitBucket.deleteMany({
      where: {
        windowResetAt: { lt: now },
        OR: [{ blockedUntil: null }, { blockedUntil: { lt: now } }],
      },
    }),
    pruneExpiredAuditLogs(),
  ]);

  // Withdraw consent links for expired retention records older than enquiry retention
  await prisma.consentRecord
    .deleteMany({
      where: { retentionExpiresAt: { lt: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) } },
    })
    .catch(() => {});

  return {
    admissionsDeleted: admissions.count,
    contactsDeleted: contacts.count,
    facilitiesDeleted: facilities.count,
    expiredSessionsDeleted: sessions.count,
    expiredChallengesDeleted: challenges.count,
    expiredResetTokensDeleted: resets.count,
    expiredRateBucketsDeleted: rateBuckets.count,
    expiredAuditLogsDeleted: auditLogs,
    auditRetentionDays: getAuditLogRetentionDays(),
  };
}
