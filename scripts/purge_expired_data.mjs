/**
 * Scheduled Data Retention & Privacy Cleanup Script
 * Removes expired enquiries, expired auth tokens/sessions, expired rate-limit buckets,
 * and expired audit logs according to configured retention policies.
 *
 * Run manually or via cron:
 *   npm run db:purge
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function parsePositiveDays(envKey, fallbackDays) {
  const val = Number.parseInt(process.env[envKey] || '', 10);
  if (!Number.isFinite(val) || val < 30) return fallbackDays;
  return Math.min(val, 3650);
}

async function main() {
  const now = new Date();
  const auditRetentionDays = parsePositiveDays('AUDIT_LOG_RETENTION_DAYS', 365);
  const auditCutoff = new Date(now.getTime() - auditRetentionDays * 24 * 60 * 60 * 1000);
  const revokedSessionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const consentArchiveCutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  const [
    admissions,
    contacts,
    facilities,
    sessions,
    challenges,
    resets,
    rateBuckets,
    auditLogs,
    consents,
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
        OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: revokedSessionCutoff } }],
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
    prisma.auditLog.deleteMany({
      where: { createdAt: { lt: auditCutoff } },
    }),
    prisma.consentRecord.deleteMany({
      where: { retentionExpiresAt: { lt: consentArchiveCutoff } },
    }),
  ]);

  const summary = {
    admissionsDeleted: admissions.count,
    contactsDeleted: contacts.count,
    facilitiesDeleted: facilities.count,
    expiredSessionsDeleted: sessions.count,
    expiredChallengesDeleted: challenges.count,
    expiredResetTokensDeleted: resets.count,
    expiredRateBucketsDeleted: rateBuckets.count,
    expiredAuditLogsDeleted: auditLogs.count,
    expiredConsentRecordsDeleted: consents.count,
  };

  console.info('[RetentionPurge] Completed:', JSON.stringify(summary));
}

main()
  .catch((err) => {
    console.error('[RetentionPurge] Error:', err instanceof Error ? err.message : 'unknown');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
