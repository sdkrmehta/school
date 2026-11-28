import type { APIRoute } from 'astro';
import {
  getAuthenticatedAdmin,
  extractSessionCookie,
  revokeSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';
import { jsonResponse, errorResponse } from '../../../lib/http';

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const rawToken = extractSessionCookie(cookies) || extractSessionCookie(request);
    const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));

    if (rawToken) {
      await revokeSessionToken(rawToken);
    }

    if (admin) {
      await logAuditEvent({
        adminUserId: admin.id,
        action: 'LOGOUT',
        entity: 'USER',
        entityId: admin.id,
        details: 'Admin logged out and session revoked',
        request,
      });
    }

    const { maxAge: _maxAge, ...deleteOptions } = getSessionCookieOptions(0);
    cookies.delete(SESSION_COOKIE_NAME, deleteOptions);

    return jsonResponse(
      {
        success: true,
        message: 'Signed out cleanly.',
      },
      200
    );
  } catch (err) {
    console.error('[API:auth/logout Error]', err);
    return errorResponse('Failed to log out.', 500);
  }
};
