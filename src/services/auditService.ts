import { prisma } from '../db/prisma';
import { getClientIp } from '../lib/http';
import { getEnvVar } from '../lib/runtimeEnv';

export type SecurityAuditOutcome = 'SUCCESS' | 'FAILURE' | 'DENIED' | 'BLOCKED';
export type SecurityAuditSeverity = 'INFO' | 'WARN' | 'HIGH' | 'CRITICAL';

export interface AuditLogParams {
  adminUserId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  outcome?: SecurityAuditOutcome;
  severity?: SecurityAuditSeverity;
  details?: Record<string, unknown> | string;
  ipAddress?: string | null;
  userAgent?: string | null;
  request?: Request | null;
}

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|token|secret|recovery|totp|seed|otp|signature|cookie|authorization|email|phone|dob|dateofbirth|address|studentname|parentname|fullname|message|comments/i;

function sanitizeDetailsObject(obj: Record<string, unknown>, depth = 0): Record<string, unknown> {
  if (depth > 4) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') {
      clean[key] = value.slice(0, 200);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      clean[key] = value;
    } else if (Array.isArray(value)) {
      clean[key] = value.slice(0, 20).map((item) =>
        typeof item === 'string' ? item.slice(0, 64) : typeof item === 'number' || typeof item === 'boolean' ? item : '[OBJECT]'
      );
    } else if (typeof value === 'object') {
      clean[key] = sanitizeDetailsObject(value as Record<string, unknown>, depth + 1);
    }
  }
  return clean;
}

function serializeAuditDetails(details: Record<string, unknown> | string | undefined): string | null {
  if (!details) return null;
  if (typeof details === 'string') {
    return details.slice(0, 500);
  }
  const clean = sanitizeDetailsObject(details);
  const serialized = JSON.stringify(clean);
  return serialized.length > 1000 ? serialized.slice(0, 1000) : serialized;
}

export async function logAuditEvent(params: AuditLogParams): Promise<void> {
  const outcome = params.outcome ?? 'SUCCESS';
  const severity = params.severity ?? (outcome === 'SUCCESS' ? 'INFO' : outcome === 'BLOCKED' || outcome === 'DENIED' ? 'WARN' : 'WARN');
  const detailsString = serializeAuditDetails(params.details);
  const resolvedIp = params.ipAddress ?? (params.request ? getClientIp(params.request) : null);
  const rawUa = params.userAgent ?? params.request?.headers.get('user-agent') ?? null;
  const safeUserAgent = rawUa ? rawUa.slice(0, 255) : null;
  const timestamp = new Date().toISOString();

  // Structured stdout/stderr JSON security event (safe for log aggregation; zero secrets/PII)
  const logEntry = {
    type: 'SECURITY_AUDIT',
    timestamp,
    action: params.action,
    entity: params.entity,
    entityId: params.entityId ?? null,
    outcome,
    severity,
    actorId: params.adminUserId ?? null,
    ipAddress: resolvedIp,
    details: detailsString,
  };

  if (severity === 'CRITICAL' || severity === 'HIGH') {
    console.error(JSON.stringify(logEntry));
  } else if (severity === 'WARN') {
    console.warn(JSON.stringify(logEntry));
  } else if (getEnvVar('NODE_ENV') !== 'test') {
    console.info(JSON.stringify(logEntry));
  }

  try {
    await prisma.auditLog.create({
      data: {
        adminUserId: params.adminUserId ?? null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId ?? null,
        outcome,
        severity,
        details: detailsString,
        ipAddress: resolvedIp,
        userAgent: safeUserAgent,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', err instanceof Error ? err.message : 'unknown');
  }
}

export function getAuditLogRetentionDays(): number {
  const configured = Number.parseInt(getEnvVar('AUDIT_LOG_RETENTION_DAYS') || '365', 10);
  if (!Number.isFinite(configured) || configured < 30) return 365;
  return Math.min(configured, 2555);
}

export async function pruneExpiredAuditLogs(): Promise<number> {
  const retentionDays = getAuditLogRetentionDays();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const res = await prisma.auditLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return res.count;
}
