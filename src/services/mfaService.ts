import prisma from '../db/prisma';
import { getEnvVar } from '../lib/runtimeEnv';
import {
  decryptString,
  encryptString,
  hmacSha256Hex,
  sha256Hex,
  timingSafeEqualStrings,
} from './cryptoService';
import { getSessionSecret } from './authService';

/**
 * Multi-Factor Authentication Service (TOTP + Rotating Recovery Codes + Challenges)
 * Implements RFC 6238 TOTP in pure WebCrypto for Node 24 & Cloudflare Workers compatibility.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_ALLOWED_DRIFT_STEPS = 1;
const MAX_CHALLENGE_ATTEMPTS = 5;
const MFA_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const TOTP_SETUP_TTL_MS = 15 * 60 * 1000; // 15 minutes

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error('Invalid Base32 TOTP secret character.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

function generateRandomToken(byteCount = 32): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(byteCount));
  return Buffer.from(bytes).toString('base64url');
}

export function generateTotpSecretBase32(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(20));
  return encodeBase32(bytes);
}

export function buildTotpUri(
  secretBase32: string,
  accountEmail: string,
  issuer = 'S.B. Public School Admin'
): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

async function computeTotpAtStep(secretBase32: string, stepCounter: number): Promise<string> {
  const keyBytes = decodeBase32(secretBase32);
  const counterBytes = new Uint8Array(8);
  let counter = Math.floor(stepCounter);
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }

  const keyCopy = new Uint8Array(keyBytes.length);
  keyCopy.set(keyBytes);
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    keyCopy.buffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const hmacBuffer = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, counterBytes.buffer);
  const hmac = new Uint8Array(hmacBuffer);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

export async function generateTotpCodeForTesting(
  secretBase32: string,
  timestampMs = Date.now()
): Promise<string> {
  const step = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS);
  return computeTotpAtStep(secretBase32, step);
}

export async function verifyTotpCode(
  secretBase32: string,
  submittedCode: string,
  lastUsedStep: number | null = null,
  timestampMs = Date.now()
): Promise<{ valid: boolean; matchedStep?: number }> {
  const clean = submittedCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false };
  }

  const currentStep = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS);
  let matchedStep: number | undefined;

  for (let offset = -TOTP_ALLOWED_DRIFT_STEPS; offset <= TOTP_ALLOWED_DRIFT_STEPS; offset += 1) {
    const candidateStep = currentStep + offset;
    if (candidateStep < 0) continue;
    const expected = await computeTotpAtStep(secretBase32, candidateStep);
    if (timingSafeEqualStrings(clean, expected)) {
      if (lastUsedStep !== null && candidateStep <= lastUsedStep) {
        // Code replay within drift window rejected
        return { valid: false };
      }
      matchedStep = candidateStep;
    }
  }

  return matchedStep !== undefined ? { valid: true, matchedStep } : { valid: false };
}

function getRecoveryCodeHmacKey(): string {
  return getEnvVar('PII_INDEX_KEY')?.trim() || getSessionSecret();
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function hashRecoveryCode(adminUserId: string, normalizedCode: string): Promise<string> {
  return hmacSha256Hex(getRecoveryCodeHmacKey(), `mfa-recovery:${adminUserId}:${normalizedCode}`);
}

export function generatePlainRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const randomBytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += RECOVERY_ALPHABET[randomBytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export async function rotateRecoveryCodes(adminUserId: string, count = 8): Promise<string[]> {
  const plaintextCodes = generatePlainRecoveryCodes(count);
  const hashedCodes = await Promise.all(
    plaintextCodes.map((code) => hashRecoveryCode(adminUserId, normalizeRecoveryCode(code)))
  );

  await prisma.$transaction([
    prisma.mfaRecoveryCode.deleteMany({ where: { adminUserId } }),
    ...hashedCodes.map((codeHash) =>
      prisma.mfaRecoveryCode.create({
        data: { adminUserId, codeHash },
      })
    ),
  ]);

  return plaintextCodes;
}

export async function consumeRecoveryCode(
  adminUserId: string,
  submittedCode: string
): Promise<boolean> {
  const normalized = normalizeRecoveryCode(submittedCode);
  if (normalized.length < 8) return false;

  const candidateHash = await hashRecoveryCode(adminUserId, normalized);
  const unusedCodes = await prisma.mfaRecoveryCode.findMany({
    where: { adminUserId, usedAt: null },
  });

  let matchedId: string | null = null;
  for (const row of unusedCodes) {
    if (timingSafeEqualStrings(candidateHash, row.codeHash)) {
      matchedId = row.id;
    }
  }

  if (!matchedId) return false;

  const res = await prisma.mfaRecoveryCode.updateMany({
    where: { id: matchedId, usedAt: null },
    data: { usedAt: new Date() },
  });

  return res.count === 1;
}

export async function getRemainingRecoveryCodeCount(adminUserId: string): Promise<number> {
  return prisma.mfaRecoveryCode.count({
    where: { adminUserId, usedAt: null },
  });
}

// ── Pending MFA Login & TOTP Enrollment Challenges ─────────────

export async function createMfaChallenge(params: {
  adminUserId?: string | null;
  purpose: 'LOGIN_MFA' | 'TOTP_SETUP' | 'WEBAUTHN_REGISTER' | 'WEBAUTHN_AUTH';
  challengeData: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  ttlMs?: number;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (params.ttlMs ?? MFA_CHALLENGE_TTL_MS));

  if (params.adminUserId) {
    await prisma.mfaChallenge.deleteMany({
      where: {
        adminUserId: params.adminUserId,
        OR: [{ expiresAt: { lt: now } }, { consumedAt: { not: null } }],
      },
    });
  }

  await prisma.mfaChallenge.create({
    data: {
      adminUserId: params.adminUserId ?? null,
      tokenHash,
      purpose: params.purpose,
      challengeData: params.challengeData,
      expiresAt,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
    },
  });

  return { rawToken, expiresAt };
}

export async function createTotpSetupChallenge(params: {
  adminUserId: string;
  email: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const secretBase32 = generateTotpSecretBase32();
  const encryptedSecret = await encryptString(secretBase32);
  const { rawToken, expiresAt } = await createMfaChallenge({
    adminUserId: params.adminUserId,
    purpose: 'TOTP_SETUP',
    challengeData: encryptedSecret,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    ttlMs: TOTP_SETUP_TTL_MS,
  });

  return {
    setupToken: rawToken,
    secretBase32,
    otpauthUri: buildTotpUri(secretBase32, params.email),
    expiresAt,
  };
}

export async function confirmTotpEnrollment(params: {
  adminUserId: string;
  setupToken: string;
  code: string;
}): Promise<{ success: boolean; recoveryCodes?: string[]; error?: string }> {
  const tokenHash = await sha256Hex(params.setupToken);
  const now = new Date();

  const challenge = await prisma.mfaChallenge.findUnique({
    where: { tokenHash },
  });

  if (
    !challenge ||
    challenge.adminUserId !== params.adminUserId ||
    challenge.purpose !== 'TOTP_SETUP' ||
    challenge.consumedAt !== null ||
    challenge.expiresAt <= now
  ) {
    return { success: false, error: 'TOTP setup session expired or invalid. Please restart setup.' };
  }

  if (challenge.attempts >= MAX_CHALLENGE_ATTEMPTS) {
    await prisma.mfaChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });
    return { success: false, error: 'Too many invalid attempts. Please generate a new TOTP setup.' };
  }

  const secretBase32 = await decryptString(challenge.challengeData);
  const verification = await verifyTotpCode(secretBase32, params.code, null);
  if (!verification.valid || verification.matchedStep === undefined) {
    const nextAttempts = challenge.attempts + 1;
    await prisma.mfaChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= MAX_CHALLENGE_ATTEMPTS ? { consumedAt: now } : {}),
      },
    });
    return { success: false, error: 'Invalid 6-digit verification code.' };
  }

  const consumed = await prisma.mfaChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) {
    return { success: false, error: 'Setup challenge was already used.' };
  }

  await prisma.adminUser.update({
    where: { id: params.adminUserId },
    data: {
      mfaEnabled: true,
      totpSecretEncrypted: challenge.challengeData,
      totpEnrolledAt: now,
      totpLastUsedStep: verification.matchedStep,
      mfaDisabledAt: null,
    },
  });

  const recoveryCodes = await rotateRecoveryCodes(params.adminUserId);
  return { success: true, recoveryCodes };
}

export async function verifyLoginMfaChallenge(params: {
  challengeToken: string;
  code: string;
  method: 'totp' | 'recovery';
}): Promise<
  | {
      success: true;
      user: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        tokenVersion: number;
        lastLogin: Date | null;
      };
      recoveryCodeUsed: boolean;
      remainingRecoveryCodes?: number;
    }
  | { success: false; error: string; locked?: boolean; adminUserId?: string }
> {
  const tokenHash = await sha256Hex(params.challengeToken);
  const now = new Date();

  const challenge = await prisma.mfaChallenge.findUnique({
    where: { tokenHash },
  });

  if (
    !challenge ||
    !challenge.adminUserId ||
    challenge.purpose !== 'LOGIN_MFA' ||
    challenge.consumedAt !== null ||
    challenge.expiresAt <= now
  ) {
    return { success: false, error: 'MFA challenge expired or invalid. Please log in again.' };
  }

  if (challenge.attempts >= MAX_CHALLENGE_ATTEMPTS) {
    await prisma.mfaChallenge.update({ where: { id: challenge.id }, data: { consumedAt: now } });
    return {
      success: false,
      error: 'Too many failed MFA attempts. Please wait and sign in again.',
      locked: true,
      adminUserId: challenge.adminUserId,
    };
  }

  const user = await prisma.adminUser.findUnique({
    where: { id: challenge.adminUserId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      tokenVersion: true,
      lastLogin: true,
      mfaEnabled: true,
      totpSecretEncrypted: true,
      totpLastUsedStep: true,
    },
  });

  if (!user || !user.isActive || !user.mfaEnabled) {
    return { success: false, error: 'Administrator account is ineligible for MFA verification.' };
  }

  let verified = false;
  let nextUsedStep: number | undefined;
  let recoveryCodeUsed = false;

  if (params.method === 'totp') {
    if (!user.totpSecretEncrypted) {
      return { success: false, error: 'TOTP authenticator is not configured for this account.' };
    }
    const secret = await decryptString(user.totpSecretEncrypted);
    const res = await verifyTotpCode(secret, params.code, user.totpLastUsedStep);
    if (res.valid && res.matchedStep !== undefined) {
      verified = true;
      nextUsedStep = res.matchedStep;
    }
  } else {
    verified = await consumeRecoveryCode(user.id, params.code);
    recoveryCodeUsed = verified;
  }

  if (!verified) {
    const nextAttempts = challenge.attempts + 1;
    await prisma.mfaChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= MAX_CHALLENGE_ATTEMPTS ? { consumedAt: now } : {}),
      },
    });
    return {
      success: false,
      error:
        nextAttempts >= MAX_CHALLENGE_ATTEMPTS
          ? 'Too many failed MFA attempts. Challenge locked; please log in again.'
          : 'Invalid authentication code.',
      locked: nextAttempts >= MAX_CHALLENGE_ATTEMPTS,
      adminUserId: user.id,
    };
  }

  const consumed = await prisma.mfaChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) {
    return { success: false, error: 'MFA challenge has already been consumed.' };
  }

  if (nextUsedStep !== undefined) {
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { totpLastUsedStep: nextUsedStep },
    });
  }

  const remainingRecoveryCodes = recoveryCodeUsed
    ? await getRemainingRecoveryCodeCount(user.id)
    : undefined;

  return {
    success: true,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion,
      lastLogin: user.lastLogin,
    },
    recoveryCodeUsed,
    remainingRecoveryCodes,
  };
}

export async function verifyUserTotpIfEnrolled(adminUserId: string, code: string): Promise<boolean> {
  const user = await prisma.adminUser.findUnique({
    where: { id: adminUserId },
    select: { totpSecretEncrypted: true, totpLastUsedStep: true, mfaEnabled: true },
  });
  if (!user || !user.mfaEnabled || !user.totpSecretEncrypted) return false;

  const secret = await decryptString(user.totpSecretEncrypted);
  const res = await verifyTotpCode(secret, code, user.totpLastUsedStep);
  if (!res.valid || res.matchedStep === undefined) return false;

  await prisma.adminUser.update({
    where: { id: adminUserId },
    data: { totpLastUsedStep: res.matchedStep },
  });
  return true;
}

export async function decryptUserTotpSecretForVerify(encrypted: string): Promise<string> {
  return decryptString(encrypted);
}
