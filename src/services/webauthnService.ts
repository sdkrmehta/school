import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import prisma from '../db/prisma';
import { getEnvVar } from '../lib/runtimeEnv';
import { createMfaChallenge } from './mfaService';
import { sha256Hex } from './cryptoService';

/**
 * WebAuthn / FIDO2 Passkey Service for Administrator Accounts
 * Uses `@simplewebauthn/server` with DB-backed single-use challenges (`MfaChallenge`)
 * so passkeys work seamlessly across stateless Cloudflare Workers & Node replicas.
 */

const RP_NAME = 'S.B. Public School Admin';
const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;

export function resolveWebAuthnOriginAndRpId(request: Request): {
  rpID: string;
  expectedOrigin: string;
} {
  const configuredOrigin = getEnvVar('PUBLIC_SITE_URL')?.trim();
  const configuredRpId = getEnvVar('RP_ID')?.trim();

  let requestOrigin = '';
  let requestHost = 'localhost';
  try {
    const reqUrl = new URL(request.url);
    requestOrigin = reqUrl.origin;
    requestHost = reqUrl.hostname;
  } catch {
    requestOrigin = 'http://localhost:4321';
  }

  let expectedOrigin = requestOrigin;
  if (configuredOrigin) {
    try {
      expectedOrigin = new URL(configuredOrigin).origin;
    } catch {
      expectedOrigin = requestOrigin;
    }
  }

  let rpID = configuredRpId || '';
  if (!rpID) {
    try {
      rpID = new URL(expectedOrigin).hostname;
    } catch {
      rpID = requestHost;
    }
  }

  return { rpID, expectedOrigin };
}

function parseTransports(raw: string | null | undefined): AuthenticatorTransport[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuthenticatorTransport[]) : undefined;
  } catch {
    return undefined;
  }
}

export async function startPasskeyRegistration(params: {
  adminUserId: string;
  email: string;
  fullName: string;
  request: Request;
  ipAddress: string | null;
}) {
  const { rpID } = resolveWebAuthnOriginAndRpId(params.request);
  const existingPasskeys = await prisma.passkeyCredential.findMany({
    where: { adminUserId: params.adminUserId },
    select: { credentialId: true, transports: true },
  });

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: params.email,
    userDisplayName: params.fullName,
    attestationType: 'none',
    excludeCredentials: existingPasskeys.map((pk) => ({
      id: pk.credentialId,
      transports: parseTransports(pk.transports),
    })),
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'required',
    },
  });

  const { rawToken } = await createMfaChallenge({
    adminUserId: params.adminUserId,
    purpose: 'WEBAUTHN_REGISTER',
    challengeData: options.challenge,
    ipAddress: params.ipAddress,
    userAgent: params.request.headers.get('user-agent'),
    ttlMs: WEBAUTHN_CHALLENGE_TTL_MS,
  });

  return { options, challengeToken: rawToken };
}

export async function finishPasskeyRegistration(params: {
  adminUserId: string;
  challengeToken: string;
  friendlyName: string;
  response: RegistrationResponseJSON;
  request: Request;
}): Promise<{ success: boolean; credentialId?: string; error?: string }> {
  const tokenHash = await sha256Hex(params.challengeToken);
  const now = new Date();

  const challenge = await prisma.mfaChallenge.findUnique({ where: { tokenHash } });
  if (
    !challenge ||
    challenge.adminUserId !== params.adminUserId ||
    challenge.purpose !== 'WEBAUTHN_REGISTER' ||
    challenge.consumedAt !== null ||
    challenge.expiresAt <= now
  ) {
    return { success: false, error: 'Passkey registration challenge expired or invalid.' };
  }

  const { rpID, expectedOrigin } = resolveWebAuthnOriginAndRpId(params.request);

  try {
    const verification = await verifyRegistrationResponse({
      response: params.response,
      expectedChallenge: challenge.challengeData,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return { success: false, error: 'Passkey attestation verification failed.' };
    }

    const consumed = await prisma.mfaChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return { success: false, error: 'Passkey challenge was already used.' };
    }

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
    const transports = credential.transports ? JSON.stringify(credential.transports) : null;

    await prisma.passkeyCredential.create({
      data: {
        adminUserId: params.adminUserId,
        credentialId: credential.id,
        publicKey: publicKeyB64,
        counter: credential.counter,
        transports,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        friendlyName: params.friendlyName.trim().slice(0, 60) || 'Admin Passkey',
      },
    });

    await prisma.adminUser.update({
      where: { id: params.adminUserId },
      data: { mfaEnabled: true, mfaDisabledAt: null },
    });

    return { success: true, credentialId: credential.id };
  } catch (err) {
    console.warn('[WebAuthn] Registration error:', err instanceof Error ? err.message : 'unknown');
    return { success: false, error: 'Passkey registration could not be verified.' };
  }
}

export async function startPasskeyAuthentication(params: {
  email?: string;
  request: Request;
  ipAddress: string | null;
}) {
  const { rpID } = resolveWebAuthnOriginAndRpId(params.request);

  let adminUserId: string | null = null;
  let allowCredentials: Array<{ id: string; transports?: AuthenticatorTransport[] }> = [];

  if (params.email) {
    const user = await prisma.adminUser.findUnique({
      where: { email: params.email.trim().toLowerCase() },
      include: { passkeys: true },
    });
    if (user && user.isActive) {
      adminUserId = user.id;
      allowCredentials = user.passkeys.map((pk) => ({
        id: pk.credentialId,
        transports: parseTransports(pk.transports),
      }));
    }
  }

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'required',
    ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
  });

  const { rawToken } = await createMfaChallenge({
    adminUserId,
    purpose: 'WEBAUTHN_AUTH',
    challengeData: options.challenge,
    ipAddress: params.ipAddress,
    userAgent: params.request.headers.get('user-agent'),
    ttlMs: WEBAUTHN_CHALLENGE_TTL_MS,
  });

  return { options, challengeToken: rawToken };
}

export async function finishPasskeyAuthentication(params: {
  challengeToken: string;
  response: AuthenticationResponseJSON;
  request: Request;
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
    }
  | { success: false; error: string }
> {
  const tokenHash = await sha256Hex(params.challengeToken);
  const now = new Date();

  const challenge = await prisma.mfaChallenge.findUnique({ where: { tokenHash } });
  if (
    !challenge ||
    challenge.purpose !== 'WEBAUTHN_AUTH' ||
    challenge.consumedAt !== null ||
    challenge.expiresAt <= now
  ) {
    return { success: false, error: 'Passkey authentication challenge expired or invalid.' };
  }

  const credentialId = params.response?.id;
  if (!credentialId || typeof credentialId !== 'string') {
    return { success: false, error: 'Missing passkey credential ID.' };
  }

  const storedCred = await prisma.passkeyCredential.findUnique({
    where: { credentialId },
    include: {
      adminUser: {
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          tokenVersion: true,
          lastLogin: true,
        },
      },
    },
  });

  if (!storedCred || !storedCred.adminUser.isActive) {
    return { success: false, error: 'Passkey is unrecognized or account is inactive.' };
  }

  if (challenge.adminUserId && challenge.adminUserId !== storedCred.adminUserId) {
    return { success: false, error: 'Passkey does not match the challenged account.' };
  }

  const { rpID, expectedOrigin } = resolveWebAuthnOriginAndRpId(params.request);

  try {
    const publicKeyBytes = new Uint8Array(Buffer.from(storedCred.publicKey, 'base64url'));
    const verification = await verifyAuthenticationResponse({
      response: params.response,
      expectedChallenge: challenge.challengeData,
      expectedOrigin,
      expectedRPID: rpID,
      credential: {
        id: storedCred.credentialId,
        publicKey: publicKeyBytes,
        counter: storedCred.counter,
        transports: parseTransports(storedCred.transports),
      },
      requireUserVerification: true,
    });

    if (!verification.verified) {
      return { success: false, error: 'Passkey assertion failed verification.' };
    }

    const consumed = await prisma.mfaChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return { success: false, error: 'Passkey challenge was already consumed.' };
    }

    await prisma.passkeyCredential.update({
      where: { id: storedCred.id },
      data: {
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: now,
      },
    });

    return {
      success: true,
      user: {
        id: storedCred.adminUser.id,
        email: storedCred.adminUser.email,
        fullName: storedCred.adminUser.fullName,
        role: storedCred.adminUser.role,
        tokenVersion: storedCred.adminUser.tokenVersion,
        lastLogin: storedCred.adminUser.lastLogin,
      },
    };
  } catch (err) {
    console.warn('[WebAuthn] Auth verification error:', err instanceof Error ? err.message : 'unknown');
    return { success: false, error: 'Passkey verification failed.' };
  }
}
