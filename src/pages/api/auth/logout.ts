import type { APIRoute } from 'astro';
import {
  serializeLogoutCookie,
  getAuthenticatedAdmin,
  SESSION_COOKIE_NAME,
} from '../../../services/authService';
import { logAuditEvent } from '../../../services/auditService';

export const POST: APIRoute = async ({ request, cookies }) => {
  const admin = await getAuthenticatedAdmin(cookies) || await getAuthenticatedAdmin(request);

  if (admin) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'LOGOUT',
      entity: 'USER',
      entityId: admin.id,
      details: `Administrator logged out: ${admin.email}`,
      request,
    });
  }

  // Clear cookie using Astro's native cookies manager
  cookies.delete(SESSION_COOKIE_NAME, { path: '/' });

  const logoutCookie = serializeLogoutCookie();

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': logoutCookie,
    },
  });
};
