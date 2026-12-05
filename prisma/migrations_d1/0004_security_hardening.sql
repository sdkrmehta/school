-- CreateTable
CREATE TABLE "MfaChallenge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "challengeData" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME NOT NULL,
    "consumedAt" DATETIME,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MfaChallenge_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MfaRecoveryCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MfaRecoveryCode_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PasskeyCredential" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT NOT NULL,
    "credentialId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "transports" TEXT,
    "deviceType" TEXT,
    "backedUp" BOOLEAN NOT NULL DEFAULT false,
    "friendlyName" TEXT NOT NULL,
    "lastUsedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasskeyCredential_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "requestedIp" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasswordResetToken_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "consentedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" DATETIME,
    "withdrawnReason" TEXT,
    "retentionExpiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "bucketKey" TEXT NOT NULL PRIMARY KEY,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowResetAt" DATETIME NOT NULL,
    "blockedUntil" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AdminUser" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "totpSecretEncrypted" TEXT,
    "totpEnrolledAt" DATETIME,
    "totpLastUsedStep" INTEGER,
    "mfaDisabledAt" DATETIME,
    "passwordChangedAt" DATETIME,
    "passwordRehashedAt" DATETIME,
    "lastLogin" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_AdminUser" ("createdAt", "email", "fullName", "id", "isActive", "lastLogin", "passwordHash", "role", "tokenVersion", "updatedAt") SELECT "createdAt", "email", "fullName", "id", "isActive", "lastLogin", "passwordHash", "role", "tokenVersion", "updatedAt" FROM "AdminUser";
DROP TABLE "AdminUser";
ALTER TABLE "new_AdminUser" RENAME TO "AdminUser";
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");
CREATE TABLE "new_AdminSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "authLevel" TEXT NOT NULL DEFAULT 'PASSWORD',
    "mfaVerifiedAt" DATETIME,
    "lastActiveAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminSession_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AdminSession" ("adminUserId", "createdAt", "expiresAt", "id", "ipAddress", "revokedAt", "tokenHash", "userAgent") SELECT "adminUserId", "createdAt", "expiresAt", "id", "ipAddress", "revokedAt", "tokenHash", "userAgent" FROM "AdminSession";
DROP TABLE "AdminSession";
ALTER TABLE "new_AdminSession" RENAME TO "AdminSession";
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");
CREATE INDEX "AdminSession_adminUserId_idx" ON "AdminSession"("adminUserId");
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");
CREATE INDEX "AdminSession_revokedAt_idx" ON "AdminSession"("revokedAt");
CREATE TABLE "new_AdmissionEnquiry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentName" TEXT NOT NULL,
    "dateOfBirth" TEXT,
    "gender" TEXT,
    "applyingForGrade" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL DEFAULT '2025-2026',
    "parentName" TEXT NOT NULL,
    "relationship" TEXT NOT NULL DEFAULT 'Parent',
    "email" TEXT NOT NULL,
    "emailHash" TEXT,
    "phone" TEXT NOT NULL,
    "phoneHash" TEXT,
    "alternatePhone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT DEFAULT 'Jharkhand',
    "pincode" TEXT,
    "isHostelRequired" BOOLEAN NOT NULL DEFAULT false,
    "isTransportRequired" BOOLEAN NOT NULL DEFAULT false,
    "previousSchool" TEXT,
    "comments" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "consentRecordId" TEXT,
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" DATETIME,
    "consentNoticeVersion" TEXT,
    "guardianConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "retentionExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_AdmissionEnquiry" ("academicYear", "address", "alternatePhone", "applyingForGrade", "city", "comments", "createdAt", "dateOfBirth", "email", "gender", "id", "isHostelRequired", "isTransportRequired", "notes", "parentName", "phone", "pincode", "previousSchool", "relationship", "state", "status", "studentName", "updatedAt") SELECT "academicYear", "address", "alternatePhone", "applyingForGrade", "city", "comments", "createdAt", "dateOfBirth", "email", "gender", "id", "isHostelRequired", "isTransportRequired", "notes", "parentName", "phone", "pincode", "previousSchool", "relationship", "state", "status", "studentName", "updatedAt" FROM "AdmissionEnquiry";
DROP TABLE "AdmissionEnquiry";
ALTER TABLE "new_AdmissionEnquiry" RENAME TO "AdmissionEnquiry";
CREATE INDEX "AdmissionEnquiry_status_idx" ON "AdmissionEnquiry"("status");
CREATE INDEX "AdmissionEnquiry_createdAt_idx" ON "AdmissionEnquiry"("createdAt");
CREATE INDEX "AdmissionEnquiry_phoneHash_idx" ON "AdmissionEnquiry"("phoneHash");
CREATE INDEX "AdmissionEnquiry_emailHash_idx" ON "AdmissionEnquiry"("emailHash");
CREATE INDEX "AdmissionEnquiry_retentionExpiresAt_idx" ON "AdmissionEnquiry"("retentionExpiresAt");
CREATE TABLE "new_ContactMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailHash" TEXT,
    "phone" TEXT NOT NULL,
    "phoneHash" TEXT,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "replyNotes" TEXT,
    "consentRecordId" TEXT,
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" DATETIME,
    "consentNoticeVersion" TEXT,
    "retentionExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_ContactMessage" ("createdAt", "email", "fullName", "id", "message", "phone", "replyNotes", "status", "subject", "updatedAt") SELECT "createdAt", "email", "fullName", "id", "message", "phone", "replyNotes", "status", "subject", "updatedAt" FROM "ContactMessage";
DROP TABLE "ContactMessage";
ALTER TABLE "new_ContactMessage" RENAME TO "ContactMessage";
CREATE INDEX "ContactMessage_status_idx" ON "ContactMessage"("status");
CREATE INDEX "ContactMessage_createdAt_idx" ON "ContactMessage"("createdAt");
CREATE INDEX "ContactMessage_phoneHash_idx" ON "ContactMessage"("phoneHash");
CREATE INDEX "ContactMessage_emailHash_idx" ON "ContactMessage"("emailHash");
CREATE INDEX "ContactMessage_retentionExpiresAt_idx" ON "ContactMessage"("retentionExpiresAt");
CREATE TABLE "new_FacilityEnquiry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "facilityType" TEXT NOT NULL,
    "parentName" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "phoneHash" TEXT,
    "email" TEXT,
    "emailHash" TEXT,
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "consentRecordId" TEXT,
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" DATETIME,
    "consentNoticeVersion" TEXT,
    "guardianConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "retentionExpiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_FacilityEnquiry" ("createdAt", "details", "email", "facilityType", "grade", "id", "notes", "parentName", "phone", "status", "studentName", "updatedAt") SELECT "createdAt", "details", "email", "facilityType", "grade", "id", "notes", "parentName", "phone", "status", "studentName", "updatedAt" FROM "FacilityEnquiry";
DROP TABLE "FacilityEnquiry";
ALTER TABLE "new_FacilityEnquiry" RENAME TO "FacilityEnquiry";
CREATE INDEX "FacilityEnquiry_facilityType_idx" ON "FacilityEnquiry"("facilityType");
CREATE INDEX "FacilityEnquiry_status_idx" ON "FacilityEnquiry"("status");
CREATE INDEX "FacilityEnquiry_createdAt_idx" ON "FacilityEnquiry"("createdAt");
CREATE INDEX "FacilityEnquiry_phoneHash_idx" ON "FacilityEnquiry"("phoneHash");
CREATE INDEX "FacilityEnquiry_emailHash_idx" ON "FacilityEnquiry"("emailHash");
CREATE INDEX "FacilityEnquiry_retentionExpiresAt_idx" ON "FacilityEnquiry"("retentionExpiresAt");
CREATE TABLE "new_AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminUserId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "outcome" TEXT NOT NULL DEFAULT 'SUCCESS',
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "details" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_AuditLog" ("action", "adminUserId", "createdAt", "details", "entity", "entityId", "id", "ipAddress", "userAgent") SELECT "action", "adminUserId", "createdAt", "details", "entity", "entityId", "id", "ipAddress", "userAgent" FROM "AuditLog";
DROP TABLE "AuditLog";
ALTER TABLE "new_AuditLog" RENAME TO "AuditLog";
CREATE INDEX "AuditLog_adminUserId_idx" ON "AuditLog"("adminUserId");
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");
CREATE INDEX "AuditLog_severity_idx" ON "AuditLog"("severity");
CREATE INDEX "AuditLog_outcome_idx" ON "AuditLog"("outcome");
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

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
