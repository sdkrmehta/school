import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import {
  errorResponse,
  getClientIp,
  jsonResponse,
  jsonWithCookies,
  parseJsonRequest,
} from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
  resetRateLimit,
} from '../../../lib/rateLimit';
import { adminLoginSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import {
  createAdminSession,
  createCsrfToken,
  createSessionToken,
  getCsrfSubjectForUser,
  hashPassword,
  needsPasswordRehash,
  parseSessionToken,
  serializeCsrfCookie,
  serializeSessionCookie,
  verifyDummyPassword,
  verifyPassword,
} from '../../../services/authService';
import { computeBlindIndex } from '../../../services/cryptoService';
import { createMfaChallenge } from '../../../services/mfaService';
import { verifyTurnstileToken } from '../../../services/turnstileService';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const ipLimit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminLogin, `ip:${ipAddress}`);
  if (!ipLimit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/login', unavailable: Boolean(ipLimit.unavailable) },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      ipLimit.unavailable
        ? 'Authentication rate limiter is unavailable.'
        : 'Too many login attempts. Please try again later.',
      ipLimit.unavailable ? 503 : 429,
      createRateLimitHeaders(ipLimit)
    );
  }

  const parsedBody = await parseJsonRequest(request, 16 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = adminLoginSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return errorResponse('Please enter a valid administrator email and password.', 400);
  }

  const normalizedEmail = validated.data.email.trim().toLowerCase();
  const password = validated.data.password;

  // Optional Turnstile verification if widget token provided
  if (validated.data.turnstileToken) {
    const captchaCheck = await verifyTurnstileToken(validated.data.turnstileToken, ipAddress, {
      expectedAction: 'admin_login',
    });
    if (!captchaCheck.success) {
      return errorResponse(captchaCheck.error || 'Security challenge failed.', captchaCheck.status || 400);
    }
  }

  const emailDigest = (await computeBlindIndex(normalizedEmail, 'email')) || normalizedEmail;
  const emailLimit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.adminLoginEmail, `em:${emailDigest}`);
  if (!emailLimit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: '/api/auth/login', scope: 'account' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      emailLimit.unavailable
        ? 'Authentication rate limiter is unavailable.'
        : 'Too many login attempts for this account. Please try again later.',
      emailLimit.unavailable ? 503 : 429,
      createRateLimitHeaders(emailLimit)
    );
  }

  const user = await prisma.adminUser.findUnique({
    where: { email: normalizedEmail },
    include: {
      _count: { select: { passkeys: true } },
    },
  });

  if (!user || !user.isActive) {
    await verifyDummyPassword(password);
    await logAuditEvent({
      action: 'LOGIN_FAILED',
      entity: 'AUTH',
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { reason: !user ? 'UNKNOWN_ACCOUNT' : 'INACTIVE_ACCOUNT' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Invalid email or password.', 401);
  }

  const validPassword = await verifyPassword(password, user.passwordHash);
  if (!validPassword) {
    await logAuditEvent({
      adminUserId: user.id,
      action: 'LOGIN_FAILED',
      entity: 'AUTH',
      outcome: 'FAILURE',
      severity: 'WARN',
      details: { reason: 'INVALID_PASSWORD' },
      ipAddress,
      userAgent,
    });
    return errorResponse('Invalid email or password.', 401);
  }

  // Transparent progressive rehash (e.g., legacy PBKDF2/bcrypt -> Argon2id on Node 24)
  if (await needsPasswordRehash(user.passwordHash)) {
    try {
      const upgradedHash = await hashPassword(password);
      await prisma.adminUser.update({
        where: { id: user.id },
        data: { passwordHash: upgradedHash, passwordRehashedAt: new Date() },
      });
      await logAuditEvent({
        adminUserId: user.id,
        action: 'PASSWORD_REHASHED',
        entity: 'AUTH',
        entityId: user.id,
        outcome: 'SUCCESS',
        severity: 'INFO',
        details: { algorithm: upgradedHash.startsWith('$argon2id$') ? 'argon2id' : 'pbkdf2' },
        ipAddress,
        userAgent,
      });
    } catch (err) {
      console.warn('[Auth] Progressive password rehash skipped:', err instanceof Error ? err.message : 'unknown');
    }
  }

  const hasPasskeys = (user._count?.passkeys ?? 0) > 0;
  const effectiveMfa = user.mfaEnabled || hasPasskeys;

  // If MFA or passkeys are enrolled, require second-factor step before minting a session cookie
  if (effectiveMfa) {
    const methods: Array<'totp' | 'recovery' | 'passkey'> = [];
    if (user.mfaEnabled && user.totpSecretEncrypted) {
      methods.push('totp', 'recovery');
    }
    if (hasPasskeys) {
      methods.push('passkey');
    }

    const challenge = await createMfaChallenge({
      adminUserId: user.id,
      purpose: 'LOGIN_MFA',
      challengeData: JSON.stringify({ methods }),
      ipAddress,
      userAgent,
    });

    await logAuditEvent({
      adminUserId: user.id,
      action: 'LOGIN_MFA_CHALLENGE',
      entity: 'AUTH',
      entityId: user.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      details: { methods },
      ipAddress,
      userAgent,
    });

    return jsonResponse(
      {
        success: true,
        mfaRequired: true,
        mfaChallengeToken: challenge.rawToken,
        methods,
      },
      200
    );
  }

  // Single-factor login (e.g. STAFF/ADMIN without MFA yet, or SUPER_ADMIN pending mandatory enrollment)
  const sessionToken = createSessionToken(user.id, user.email, user.tokenVersion);
  const parsedToken = parseSessionToken(sessionToken);
  const expiresAtMs = parsedToken?.expiresAt ?? Date.now() + 12 * 60 * 60 * 1000;

  await createAdminSession(user.id, sessionToken, expiresAtMs, request, {
    authLevel: 'PASSWORD',
  });

  await prisma.adminUser.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  });

  await Promise.all([
    resetRateLimit(`${RATE_LIMIT_PROFILES.adminLogin.name}:ip:${ipAddress}`),
    resetRateLimit(`${RATE_LIMIT_PROFILES.adminLoginEmail.name}:em:${emailDigest}`),
  ]);

  const csrfToken = createCsrfToken(getCsrfSubjectForUser(user.id));

  await logAuditEvent({
    adminUserId: user.id,
    action: 'LOGIN',
    entity: 'AUTH',
    entityId: user.id,
    outcome: 'SUCCESS',
    severity: 'INFO',
    details: { role: user.role, authLevel: 'PASSWORD', mfaEnrollmentRequired: user.role === 'SUPER_ADMIN' },
    ipAddress,
    userAgent,
  });

  return jsonWithCookies(
    {
      success: true,
      mfaRequired: false,
      mfaEnrollmentRequired: user.role === 'SUPER_ADMIN',
      csrfToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        mfaEnabled: false,
        authLevel: 'PASSWORD',
      },
    },
    200,
    [serializeSessionCookie(sessionToken), serializeCsrfCookie(csrfToken)]
  );
};
