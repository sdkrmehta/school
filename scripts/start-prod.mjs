/**
 * Production Startup Guard & Lifecycle Runner
 * - Validates critical security environment variables before booting the HTTP server
 * - Never prints secret values, keys, or connection strings to stdout/stderr
 * - Coordinates graceful shutdown on SIGTERM / SIGINT
 */

import { pathToFileURL } from 'node:url';
import path from 'node:path';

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
];

function isWeakSecret(val) {
  if (!val || val.trim().length < 32) return true;
  const lower = val.trim().toLowerCase();
  return WEAK_SECRET_MARKERS.some((marker) => lower.includes(marker));
}

function validateStartupEnv() {
  const errors = [];
  const env = process.env;

  const sessionSecret = env.SESSION_SECRET?.trim() || '';
  if (!sessionSecret || isWeakSecret(sessionSecret)) {
    errors.push('SESSION_SECRET must be set to a cryptographically random value (>= 32 characters).');
  }

  const piiKey = env.PII_ENCRYPTION_KEY?.trim() || '';
  if (!piiKey || isWeakSecret(piiKey)) {
    errors.push('PII_ENCRYPTION_KEY must be set to a cryptographically random value (>= 32 characters).');
  } else if (piiKey === sessionSecret) {
    errors.push('PII_ENCRYPTION_KEY must be distinct from SESSION_SECRET.');
  }

  if (env.ALLOW_INSECURE_LOCAL_HTTP === 'true') {
    errors.push('ALLOW_INSECURE_LOCAL_HTTP=true is forbidden in production.');
  }

  if (env.TURNSTILE_DEV_BYPASS === 'true' || env.TURNSTILE_DEV_BYPASS === '1') {
    errors.push('TURNSTILE_DEV_BYPASS is forbidden in production.');
  }

  if (env.SEED_DEMO_DATA === 'true') {
    errors.push('SEED_DEMO_DATA=true is forbidden in production.');
  }

  const tsSecret = env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim() || '';
  if (!tsSecret || tsSecret.length < 10 || tsSecret.toLowerCase().includes('placeholder')) {
    errors.push('CLOUDFLARE_TURNSTILE_SECRET_KEY must be configured with a valid production secret.');
  }

  const siteUrl = env.PUBLIC_SITE_URL?.trim() || '';
  if (!siteUrl) {
    errors.push('PUBLIC_SITE_URL must be configured.');
  } else {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('PUBLIC_SITE_URL must use https:// in production.');
      }
      if (['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname)) {
        errors.push('PUBLIC_SITE_URL cannot use localhost/loopback hosts in production.');
      }
    } catch {
      errors.push('PUBLIC_SITE_URL must be a valid URL.');
    }
  }

  const dbUrl = env.DATABASE_URL?.trim() || '';
  if (!dbUrl || dbUrl.startsWith('file:')) {
    errors.push('DATABASE_URL must point to PostgreSQL in Node production.');
  } else if (
    !/sslmode=(require|verify-ca|verify-full)/i.test(dbUrl) &&
    env.DATABASE_SSL_INTERNAL !== 'true'
  ) {
    console.warn(
      '[Startup] WARNING: DATABASE_URL lacks sslmode=require/verify-full. Ensure internal network isolation or enable TLS.'
    );
  }

  const hasRedis = Boolean(env.REDIS_URL?.trim());
  const hasRedisRest = Boolean(env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim());
  const dbLimiter = env.RATE_LIMIT_BACKEND?.toLowerCase() === 'database';
  if (!hasRedis && !hasRedisRest && !dbLimiter) {
    errors.push(
      'Distributed rate limiting requires REDIS_URL, UPSTASH_REDIS_REST_URL+UPSTASH_REDIS_REST_TOKEN, or RATE_LIMIT_BACKEND=database.'
    );
  }

  if (errors.length > 0) {
    console.error('[Startup] Refusing to start due to invalid production security configuration:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}

async function boot() {
  validateStartupEnv();

  const entryPath = path.resolve(process.cwd(), 'dist/server/entry.mjs');
  const entryMod = await import(pathToFileURL(entryPath).href);

  const shutdown = (signal) => {
    console.info(`[Startup] Received ${signal}; draining HTTP connections and shutting down...`);
    if (typeof entryMod?.stopServer === 'function') {
      Promise.resolve(entryMod.stopServer()).finally(() => process.exit(0));
      setTimeout(() => process.exit(0), 5000).unref();
    } else {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  console.info('[Startup] Production security configuration verified; server active.');
}

boot().catch((err) => {
  console.error('[Startup] Fatal boot error:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
