import { getDatabaseBinding, getEnvVar, isProductionRuntime, isWorkersRuntime } from './runtimeEnv';

const WEAK_SECRET_MARKERS = [
  'change-this',
  'changeme',
  'replace-with',
  'placeholder',
  'dev-secret',
  'example',
  'dummy',
  'test-secret',
  'default-secret',
  'your-secret',
  'your_secret',
];

export function isWeakSecretValue(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length < 32) return true;
  const lower = trimmed.toLowerCase();
  return WEAK_SECRET_MARKERS.some((marker) => lower.includes(marker));
}

export interface ConfigValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateProductionConfig(): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isProductionRuntime()) {
    return { ok: true, errors, warnings };
  }

  const sessionSecret = getEnvVar('SESSION_SECRET')?.trim();
  if (!sessionSecret) {
    errors.push('SESSION_SECRET must be set in production.');
  } else if (isWeakSecretValue(sessionSecret)) {
    errors.push('SESSION_SECRET is too weak or contains a placeholder value (minimum 32 random chars required).');
  }

  const piiKey = getEnvVar('PII_ENCRYPTION_KEY')?.trim();
  if (!piiKey) {
    errors.push('PII_ENCRYPTION_KEY must be set in production for encrypting sensitive student/parent PII.');
  } else if (isWeakSecretValue(piiKey)) {
    errors.push('PII_ENCRYPTION_KEY is too weak or contains a placeholder value (minimum 32 random chars required).');
  } else if (sessionSecret && piiKey === sessionSecret) {
    errors.push('PII_ENCRYPTION_KEY must be distinct from SESSION_SECRET.');
  }

  if (getEnvVar('ALLOW_INSECURE_LOCAL_HTTP') === 'true') {
    errors.push('ALLOW_INSECURE_LOCAL_HTTP must never be enabled in production.');
  }

  if (getEnvVar('TURNSTILE_DEV_BYPASS') === 'true' || getEnvVar('TURNSTILE_DEV_BYPASS') === '1') {
    errors.push('TURNSTILE_DEV_BYPASS must never be enabled in production.');
  }

  const turnstileSecret = getEnvVar('CLOUDFLARE_TURNSTILE_SECRET_KEY')?.trim();
  if (!turnstileSecret || turnstileSecret.length < 10 || isWeakPlaceholder(turnstileSecret)) {
    errors.push('CLOUDFLARE_TURNSTILE_SECRET_KEY must be configured with a valid production secret.');
  }

  const siteUrl = getEnvVar('PUBLIC_SITE_URL')?.trim();
  if (!siteUrl) {
    errors.push('PUBLIC_SITE_URL must be configured with the canonical https:// origin in production.');
  } else {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('PUBLIC_SITE_URL must use https:// in production.');
      }
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '0.0.0.0') {
        errors.push('PUBLIC_SITE_URL cannot point to localhost or loopback addresses in production.');
      }
    } catch {
      errors.push('PUBLIC_SITE_URL is not a valid URL.');
    }
  }

  // Runtime-specific database & distributed rate-limit checks
  if (!isWorkersRuntime() && !getDatabaseBinding()) {
    const dbUrl = getEnvVar('DATABASE_URL')?.trim();
    if (!dbUrl) {
      errors.push('DATABASE_URL must be configured in production.');
    } else if (dbUrl.startsWith('file:')) {
      errors.push('SQLite file: databases are not supported for Node.js production; configure PostgreSQL.');
    } else if (
      (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) &&
      !/sslmode=(require|verify-ca|verify-full)/i.test(dbUrl) &&
      getEnvVar('DATABASE_SSL_INTERNAL') !== 'true'
    ) {
      warnings.push(
        'DATABASE_URL does not enforce TLS (sslmode=require/verify-full); set sslmode or DATABASE_SSL_INTERNAL=true if using an isolated private container network.'
      );
    }

    const hasRedis = Boolean(getEnvVar('REDIS_URL')?.trim());
    const hasRedisRest = Boolean(
      getEnvVar('UPSTASH_REDIS_REST_URL')?.trim() && getEnvVar('UPSTASH_REDIS_REST_TOKEN')?.trim()
    );
    const dbLimiter = getEnvVar('RATE_LIMIT_BACKEND')?.toLowerCase() === 'database';
    if (!hasRedis && !hasRedisRest && !dbLimiter) {
      errors.push(
        'Shared rate limiting requires REDIS_URL, UPSTASH_REDIS_REST_URL+UPSTASH_REDIS_REST_TOKEN, or RATE_LIMIT_BACKEND=database in production.'
      );
    }
  }

  if (getEnvVar('SEED_DEMO_DATA') === 'true') {
    errors.push('SEED_DEMO_DATA must never be enabled in production.');
  }

  if (!getEnvVar('RP_ID')?.trim() && siteUrl) {
    warnings.push('RP_ID is unset; deriving WebAuthn Relying Party ID from PUBLIC_SITE_URL.');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

function isWeakPlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes('placeholder') ||
    lower.includes('replace-with') ||
    lower.includes('changeme') ||
    lower.includes('1x0000000000000000000000000000000aa')
  );
}

export function assertProductionConfigValid(): void {
  const result = validateProductionConfig();
  if (!result.ok) {
    throw new Error(`Invalid production security configuration:\n- ${result.errors.join('\n- ')}`);
  }
}
