import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import {
  errorResponse,
  getClientIp,
  jsonResponse,
  parseJsonRequest,
} from '../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../lib/rateLimit';
import { getEnvVar } from '../../../lib/runtimeEnv';
import { forgotPasswordSchema } from '../../../lib/validation';
import { logAuditEvent } from '../../../services/auditService';
import { createPasswordResetToken, PASSWORD_RESET_TTL_MS } from '../../../services/authService';
import { computeBlindIndex, sha256Hex } from '../../../services/cryptoService';
import { sendPasswordResetEmail } from '../../../services/emailService';
import { verifyTurnstileToken } from '../../../services/turnstileService';

const GENERIC_RESET_RESPONSE = {
  success: true,
  message:
    'If an active administrator account matches that email, password reset instructions have been sent.',
};

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');

  const ipLimit = await checkProfileRateLimit(
    RATE_LIMIT_PROFILES.passwordResetRequest,
    `ip:${ipAddress}`
  );
  if (!ipLimit.allowed) {
    await logAuditEvent({
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'AUTH',
      outcome: 'BLOCKED',
      severity: 'WARN',
      details: { endpoint: '/api/auth/forgot-password' },
      ipAddress,
      userAgent,
    });
    return errorResponse(
      ipLimit.unavailable
        ? 'Security service temporarily unavailable.'
        : 'Too many password reset requests. Please try again later.',
      ipLimit.unavailable ? 503 : 429,
      createRateLimitHeaders(ipLimit)
    );
  }

  const parsed = await parseJsonRequest(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = forgotPasswordSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Please provide a valid email address.', 400);
  }

  const turnstileResult = await verifyTurnstileToken(validated.data.turnstileToken, ipAddress, {
    expectedAction: 'forgot_password',
  });
  if (!turnstileResult.success) {
    return errorResponse(
      turnstileResult.error || 'Security verification failed.',
      turnstileResult.status || 400
    );
  }

  const normalizedEmail = validated.data.email.trim().toLowerCase();
  const emailDigest = (await computeBlindIndex(normalizedEmail, 'email')) || normalizedEmail;
  const emailLimit = await checkProfileRateLimit(
    RATE_LIMIT_PROFILES.passwordResetRequest,
    `em:${emailDigest}`
  );
  if (!emailLimit.allowed) {
    // Still return generic 200 to prevent account enumeration by observing per-email 429 vs IP 429
    return jsonResponse(GENERIC_RESET_RESPONSE, 200, createRateLimitHeaders(ipLimit));
  }

  const user = await prisma.adminUser.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, fullName: true, isActive: true },
  });

  if (user && user.isActive) {
    const { rawToken } = await createPasswordResetToken(user.id, ipAddress);
    const configuredOrigin = getEnvVar('PUBLIC_SITE_URL')?.trim();
    let origin = url.origin;
    if (configuredOrigin) {
      try {
        origin = new URL(configuredOrigin).origin;
      } catch {
        origin = url.origin;
      }
    }

    // Deliver token in URL fragment (#token=) so it is never transmitted in GET logs or Referer
    const resetUrl = `${origin}/admin/reset-password#token=${encodeURIComponent(rawToken)}`;

    await sendPasswordResetEmail({
      toEmail: user.email,
      fullName: user.fullName,
      resetUrl,
      expiresMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60000),
    });

    await logAuditEvent({
      adminUserId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'AUTH',
      entityId: user.id,
      outcome: 'SUCCESS',
      severity: 'INFO',
      ipAddress,
      userAgent,
    });
  } else {
    // Constant-shape work to minimize timing difference without exposing existence
    await sha256Hex(`dummy-reset-${normalizedEmail}-${Date.now()}`);
    await logAuditEvent({
      action: 'PASSWORD_RESET_REQUESTED',
      entity: 'AUTH',
      outcome: 'FAILURE',
      severity: 'INFO',
      details: { reason: 'NO_ACTIVE_MATCH' },
      ipAddress,
      userAgent,
    });
  }

  return jsonResponse(GENERIC_RESET_RESPONSE, 200, createRateLimitHeaders(ipLimit));
};
