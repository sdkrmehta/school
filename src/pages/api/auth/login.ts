import type { APIRoute } from 'astro';
import prisma from '../../../db/prisma';
import { adminLoginSchema } from '../../../lib/validation';
import {
  verifyPassword,
  createSessionToken,
  serializeSessionCookie,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const body = await request.json();

    const parseResult = adminLoginSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(JSON.stringify({ success: false, error: 'Valid email and password required.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { email, password } = parseResult.data;

    const user = await prisma.adminUser.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      return new Response(JSON.stringify({ success: false, error: 'Invalid email or password.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      return new Response(JSON.stringify({ success: false, error: 'Invalid email or password.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Update lastLogin
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // Create session token and cookie
    const sessionToken = createSessionToken(user.id, user.email);

    // Set cookie using Astro's native cookies manager
    const isProdHttps = process.env.NODE_ENV === 'production' && process.env.PUBLIC_SITE_URL?.startsWith('https');
    cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(isProdHttps),
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    // Also serialize manually for response headers fallback
    const cookieHeader = serializeSessionCookie(sessionToken);

    await logAuditEvent({
      adminUserId: user.id,
      action: 'LOGIN',
      entity: 'USER',
      entityId: user.id,
      details: `Successful administrator login for ${user.email}`,
      request,
    });

    return new Response(
      JSON.stringify({
        success: true,
        user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookieHeader,
        },
      }
    );
  } catch (err: any) {
    console.error('[API:auth/login Error]', err);
    return new Response(JSON.stringify({ success: false, error: 'Authentication service error.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
