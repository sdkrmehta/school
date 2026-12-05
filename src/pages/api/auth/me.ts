import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { errorResponse, getClientIp, jsonWithCookies } from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import {
  createCsrfToken,
  extractCsrfCookie,
  getAuthenticatedAdmin,
  getCsrfSubjectForUser,
  serializeCsrfCookie,
  verifyCsrfToken,
} from '../../../services/authService';
import { getRemainingRecoveryCodeCount } from '../../../services/mfaService';

export const GET: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authSession, ipAddress);
  if (!limit.allowed) {
    return errorResponse(
      'Too many requests.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const admin = await getAuthenticatedAdmin(cookies || request);
  if (!admin) {
    return errorResponse('Not authenticated.', 401);
  }

  const subject = getCsrfSubjectForUser(admin.id);
  const existingCsrf = extractCsrfCookie(cookies || request);
  const validExisting = existingCsrf && verifyCsrfToken(existingCsrf, subject);
  const csrfToken = validExisting ? existingCsrf : createCsrfToken(subject);

  const [passkeys, remainingRecoveryCodes] = await Promise.all([
    prisma.passkeyCredential.findMany({
      where: { adminUserId: admin.id },
      select: {
        id: true,
        friendlyName: true,
        deviceType: true,
        backedUp: true,
        lastUsedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    getRemainingRecoveryCodeCount(admin.id),
  ]);

  const setCookies = validExisting ? [] : [serializeCsrfCookie(csrfToken)];

  return jsonWithCookies(
    {
      authenticated: true,
      csrfToken,
      user: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        lastLogin: admin.lastLogin,
        mfaEnabled: admin.mfaEnabled,
        authLevel: admin.authLevel,
        mfaEnrollmentRequired: admin.mfaEnrollmentRequired,
        mfaStepUpRequired: admin.mfaStepUpRequired,
        hasPasskeys: admin.hasPasskeys,
        remainingRecoveryCodes,
        passkeys,
      },
    },
    200,
    setCookies,
    createRateLimitHeaders(limit)
  );
};
