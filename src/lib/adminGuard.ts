import {
  getAuthenticatedAdmin,
  hasRequiredRole,
  isSuperAdminMfaSatisfied,
  type AdminRole,
  type AuthenticatedAdmin,
} from '../services/authService';
import { logAuditEvent } from '../services/auditService';
import { errorResponse, getClientIp, jsonResponse } from './http';
import {
  checkProfileRateLimit,
  createRateLimitHeaders,
  type RateLimitProfile,
} from './rateLimit';

export interface AdminAccessOptions {
  allowedRoles: readonly AdminRole[];
  rateLimitProfile: RateLimitProfile;
  requireSuperAdminMfa?: boolean;
  deniedMessage?: string;
  scope?: string;
}

export type AdminAccessResult =
  | { ok: true; admin: AuthenticatedAdmin; ipAddress: string; rateLimitHeaders: Record<string, string> }
  | { ok: false; response: Response };

export async function requireAdminAccess(
  context: { request: Request; cookies?: unknown; clientAddress?: string },
  options: AdminAccessOptions
): Promise<AdminAccessResult> {
  const { request, cookies, clientAddress } = context;
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);
  const userAgent = request.headers.get('user-agent');
  const pathname = new URL(request.url).pathname;

  const admin = (await getAuthenticatedAdmin(cookies)) || (await getAuthenticatedAdmin(request));
  if (!admin) {
    return { ok: false, response: errorResponse('Unauthorized.', 401) };
  }

  if (!hasRequiredRole(admin, options.allowedRoles)) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'ACCESS_DENIED',
      entity: 'AUTHZ',
      outcome: 'DENIED',
      severity: 'WARN',
      details: { endpoint: pathname, role: admin.role },
      ipAddress,
      userAgent,
    });
    return {
      ok: false,
      response: errorResponse(options.deniedMessage || 'Insufficient permissions.', 403),
    };
  }

  if (options.requireSuperAdminMfa && !isSuperAdminMfaSatisfied(admin)) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'MFA_ENFORCEMENT_BLOCKED',
      entity: 'AUTH',
      entityId: admin.id,
      outcome: 'DENIED',
      severity: 'WARN',
      details: { endpoint: pathname, mfaEnabled: admin.mfaEnabled, authLevel: admin.authLevel },
      ipAddress,
      userAgent,
    });
    return {
      ok: false,
      response: jsonResponse(
        {
          error:
            'Super Administrators must enroll and sign in with Multi-Factor Authentication (TOTP or Passkey) before accessing this resource.',
          code: 'MFA_ENROLLMENT_REQUIRED',
          mfaEnrollmentRequired: admin.mfaEnrollmentRequired,
        },
        403
      ),
    };
  }

  const rate = await checkProfileRateLimit(
    options.rateLimitProfile,
    `${options.scope || pathname}:${admin.id}:${ipAddress}`
  );
  const rateLimitHeaders = createRateLimitHeaders(rate);

  if (!rate.allowed) {
    await logAuditEvent({
      adminUserId: admin.id,
      action: 'RATE_LIMIT_EXCEEDED',
      entity: 'SECURITY',
      outcome: 'BLOCKED',
      severity: 'HIGH',
      details: { endpoint: pathname, unavailable: Boolean(rate.unavailable) },
      ipAddress,
      userAgent,
    });
    return {
      ok: false,
      response: errorResponse(
        rate.unavailable
          ? 'Rate limiting service temporarily unavailable.'
          : 'Too many administrative requests. Please slow down and try again.',
        rate.unavailable ? 503 : 429,
        rateLimitHeaders
      ),
    };
  }

  return { ok: true, admin, ipAddress, rateLimitHeaders };
}
