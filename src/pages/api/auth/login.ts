import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import {
  verifyPassword,
  verifyDummyPassword,
  createSessionToken,
  createAdminSession,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { adminLoginSchema } from '../../../lib/validation';
import { parseJsonRequest, errorResponse, jsonResponse, getClientIp } from '../../../lib/http';
import { checkRateLimit, resetRateLimit } from '../../../lib/rateLimit';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const clientIp = getClientIp(request);

    const ipLimit = checkRateLimit(`login:ip:${clientIp}`, 10, LOGIN_WINDOW_MS, LOGIN_WINDOW_MS);
    if (!ipLimit.allowed) {
      return errorResponse(
        `Too many login attempts from this network. Please wait ${ipLimit.retryAfterSeconds} seconds.`,
        429,
        { 'Retry-After': String(ipLimit.retryAfterSeconds) }
      );
    }

    const parsed = await parseJsonRequest(request, 8 * 1024);
    if (!parsed.ok) return parsed.response;

    const validation = adminLoginSchema.safeParse(parsed.data);
    if (!validation.success) {
      return errorResponse(validation.error.issues[0]?.message || 'Invalid credentials format.', 400);
    }

    const { email, password } = validation.data;
    const accountKey = `login:acct:${email}:${clientIp}`;

    const accountLimit = checkRateLimit(accountKey, 5, LOGIN_WINDOW_MS, LOGIN_WINDOW_MS);
    if (!accountLimit.allowed) {
      return errorResponse(
        `Too many failed login attempts. Please wait ${accountLimit.retryAfterSeconds} seconds.`,
        429,
        { 'Retry-After': String(accountLimit.retryAfterSeconds) }
      );
    }

    const user = await prisma.adminUser.findUnique({ where: { email } });

    if (!user || !user.isActive) {
      // Perform dummy bcrypt comparison to minimize timing side-channel
      await verifyDummyPassword(password);
      return errorResponse('Invalid email or password.', 401);
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      return errorResponse('Invalid email or password.', 401);
    }

    resetRateLimit(accountKey);

    const sessionToken = createSessionToken(user.id, user.email, user.tokenVersion);
    const expiresAtMs = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;

    await createAdminSession(user.id, sessionToken, expiresAtMs, request);

    await prisma.adminUser.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    await logAuditEvent({
      adminUserId: user.id,
      action: 'LOGIN',
      entity: 'USER',
      entityId: user.id,
      details: `Admin login successful (${user.role})`,
      request,
    });

    cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());

    return jsonResponse(
      {
        success: true,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      },
      200
    );
  } catch (err) {
    console.error('[API:auth/login Error]', err);
    return errorResponse('Authentication service error occurred.', 500);
  }
};
