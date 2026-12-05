-- AlterTable
ALTER TABLE "AdminUser" ADD COLUMN     "mfaDisabledAt" TIMESTAMP(3),
ADD COLUMN     "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordChangedAt" TIMESTAMP(3),
ADD COLUMN     "passwordRehashedAt" TIMESTAMP(3),
ADD COLUMN     "totpEnrolledAt" TIMESTAMP(3),
ADD COLUMN     "totpLastUsedStep" INTEGER,
ADD COLUMN     "totpSecretEncrypted" TEXT;

-- AlterTable
ALTER TABLE "AdminSession" ADD COLUMN     "authLevel" TEXT NOT NULL DEFAULT 'PASSWORD',
ADD COLUMN     "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "mfaVerifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AdmissionEnquiry" ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "consentGiven" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentNoticeVersion" TEXT,
ADD COLUMN     "consentRecordId" TEXT,
ADD COLUMN     "emailHash" TEXT,
ADD COLUMN     "guardianConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phoneHash" TEXT,
ADD COLUMN     "retentionExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ContactMessage" ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "consentGiven" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentNoticeVersion" TEXT,
ADD COLUMN     "consentRecordId" TEXT,
ADD COLUMN     "emailHash" TEXT,
ADD COLUMN     "phoneHash" TEXT,
ADD COLUMN     "retentionExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "FacilityEnquiry" ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "consentGiven" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentNoticeVersion" TEXT,
ADD COLUMN     "consentRecordId" TEXT,
ADD COLUMN     "emailHash" TEXT,
ADD COLUMN     "guardianConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phoneHash" TEXT,
ADD COLUMN     "retentionExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "outcome" TEXT NOT NULL DEFAULT 'SUCCESS',
ADD COLUMN     "severity" TEXT NOT NULL DEFAULT 'INFO';

-- CreateTable
CREATE TABLE "MfaChallenge" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "challengeData" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MfaChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MfaRecoveryCode" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MfaRecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasskeyCredential" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "credentialId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "transports" TEXT,
    "deviceType" TEXT,
    "backedUp" BOOLEAN NOT NULL DEFAULT false,
    "friendlyName" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasskeyCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "requestedIp" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "formType" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "noticeVersion" TEXT NOT NULL,
    "purposeSummary" TEXT NOT NULL,
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "guardianConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "principalEmailHash" TEXT,
    "principalPhoneHash" TEXT,
    "ipAddressHash" TEXT,
    "userAgentSummary" TEXT,
    "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawnReason" TEXT,
    "retentionExpiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "bucketKey" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowResetAt" TIMESTAMP(3) NOT NULL,
    "blockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("bucketKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "MfaChallenge_tokenHash_key" ON "MfaChallenge"("tokenHash");

-- CreateIndex
CREATE INDEX "MfaChallenge_adminUserId_idx" ON "MfaChallenge"("adminUserId");

-- CreateIndex
CREATE INDEX "MfaChallenge_expiresAt_idx" ON "MfaChallenge"("expiresAt");

-- CreateIndex
CREATE INDEX "MfaRecoveryCode_adminUserId_idx" ON "MfaRecoveryCode"("adminUserId");

-- CreateIndex
CREATE INDEX "MfaRecoveryCode_adminUserId_usedAt_idx" ON "MfaRecoveryCode"("adminUserId", "usedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasskeyCredential_credentialId_key" ON "PasskeyCredential"("credentialId");

-- CreateIndex
CREATE INDEX "PasskeyCredential_adminUserId_idx" ON "PasskeyCredential"("adminUserId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_adminUserId_idx" ON "PasswordResetToken"("adminUserId");

-- CreateIndex
CREATE INDEX "PasswordResetToken_expiresAt_idx" ON "PasswordResetToken"("expiresAt");

-- CreateIndex
CREATE INDEX "ConsentRecord_entityType_entityId_idx" ON "ConsentRecord"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "ConsentRecord_principalPhoneHash_idx" ON "ConsentRecord"("principalPhoneHash");

-- CreateIndex
CREATE INDEX "ConsentRecord_principalEmailHash_idx" ON "ConsentRecord"("principalEmailHash");

-- CreateIndex
CREATE INDEX "ConsentRecord_retentionExpiresAt_idx" ON "ConsentRecord"("retentionExpiresAt");

-- CreateIndex
CREATE INDEX "RateLimitBucket_windowResetAt_idx" ON "RateLimitBucket"("windowResetAt");

-- CreateIndex
CREATE INDEX "RateLimitBucket_blockedUntil_idx" ON "RateLimitBucket"("blockedUntil");

-- CreateIndex
CREATE INDEX "AdminSession_revokedAt_idx" ON "AdminSession"("revokedAt");

-- CreateIndex
CREATE INDEX "AdmissionEnquiry_phoneHash_idx" ON "AdmissionEnquiry"("phoneHash");

-- CreateIndex
CREATE INDEX "AdmissionEnquiry_emailHash_idx" ON "AdmissionEnquiry"("emailHash");

-- CreateIndex
CREATE INDEX "AdmissionEnquiry_retentionExpiresAt_idx" ON "AdmissionEnquiry"("retentionExpiresAt");

-- CreateIndex
CREATE INDEX "ContactMessage_phoneHash_idx" ON "ContactMessage"("phoneHash");

-- CreateIndex
CREATE INDEX "ContactMessage_emailHash_idx" ON "ContactMessage"("emailHash");

-- CreateIndex
CREATE INDEX "ContactMessage_retentionExpiresAt_idx" ON "ContactMessage"("retentionExpiresAt");

-- CreateIndex
CREATE INDEX "FacilityEnquiry_phoneHash_idx" ON "FacilityEnquiry"("phoneHash");

-- CreateIndex
CREATE INDEX "FacilityEnquiry_emailHash_idx" ON "FacilityEnquiry"("emailHash");

-- CreateIndex
CREATE INDEX "FacilityEnquiry_retentionExpiresAt_idx" ON "FacilityEnquiry"("retentionExpiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_severity_idx" ON "AuditLog"("severity");

-- CreateIndex
CREATE INDEX "AuditLog_outcome_idx" ON "AuditLog"("outcome");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "MfaChallenge" ADD CONSTRAINT "MfaChallenge_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MfaRecoveryCode" ADD CONSTRAINT "MfaRecoveryCode_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasskeyCredential" ADD CONSTRAINT "PasskeyCredential_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
