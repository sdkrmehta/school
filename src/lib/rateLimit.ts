import { prisma } from '../db/prisma';
import { getEnvVar, isProductionRuntime, isWorkersRuntime } from './runtimeEnv';

/**
 * Distributed Rate Limiter & Shared Token Replay Store
 *
 * Supported backends:
 * 1. `redis` (Node.js TCP via `ioredis`, configured by `REDIS_URL`)
 * 2. `redis-rest` (Upstash/HTTP Redis REST, configured by `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`)
 * 3. `database` (Shared PostgreSQL / Cloudflare D1 `RateLimitBucket` table via Prisma)
 * 4. `memory` (Bounded TTL fallback strictly prohibited in production)
 */

export interface RateLimitProfile {
  name: string;
  limit: number;
  windowMs: number;
  blockDurationMs: number;
}

export const RATE_LIMIT_PROFILES = {
  adminLogin: {
    name: 'admin_login',
    limit: 5,
    windowMs: 15 * 60 * 1000,
    blockDurationMs: 15 * 60 * 1000,
  },
  adminLoginEmail: {
    name: 'admin_login_email',
    limit: 6,
    windowMs: 15 * 60 * 1000,
    blockDurationMs: 15 * 60 * 1000,
  },
  passwordResetRequest: {
    name: 'password_reset_req',
    limit: 3,
    windowMs: 15 * 60 * 1000,
    blockDurationMs: 30 * 60 * 1000,
  },
  passwordResetConfirm: {
    name: 'password_reset_confirm',
    limit: 5,
    windowMs: 15 * 60 * 1000,
    blockDurationMs: 30 * 60 * 1000,
  },
  mfaVerify: {
    name: 'mfa_verify',
    limit: 5,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 15 * 60 * 1000,
  },
  authPasskey: {
    name: 'auth_passkey',
    limit: 10,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 15 * 60 * 1000,
  },
  passwordChange: {
    name: 'password_change',
    limit: 5,
    windowMs: 15 * 60 * 1000,
    blockDurationMs: 15 * 60 * 1000,
  },
  authSession: {
    name: 'auth_session',
    limit: 60,
    windowMs: 60 * 1000,
    blockDurationMs: 60 * 1000,
  },
  admissionEnquiry: {
    name: 'admission_enquiry',
    limit: 4,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
  contactEnquiry: {
    name: 'contact_enquiry',
    limit: 5,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
  hostelEnquiry: {
    name: 'hostel_enquiry',
    limit: 4,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
  transportEnquiry: {
    name: 'transport_enquiry',
    limit: 4,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
  unifiedEnquiry: {
    name: 'unified_enquiry',
    limit: 5,
    windowMs: 10 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
  adminRead: {
    name: 'admin_read',
    limit: 60,
    windowMs: 60 * 1000,
    blockDurationMs: 60 * 1000,
  },
  adminMutation: {
    name: 'admin_mutation',
    limit: 30,
    windowMs: 60 * 1000,
    blockDurationMs: 2 * 60 * 1000,
  },
  adminSensitive: {
    name: 'admin_sensitive',
    limit: 15,
    windowMs: 5 * 60 * 1000,
    blockDurationMs: 10 * 60 * 1000,
  },
} as const satisfies Record<string, RateLimitProfile>;

export type RateLimitBackend = 'redis' | 'redis-rest' | 'database' | 'memory' | 'unavailable';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
  backend: RateLimitBackend;
  unavailable?: boolean;
}

interface MemoryBucket {
  count: number;
  resetAt: number;
  blockedUntil?: number;
}

const MAX_MEMORY_BUCKETS = 10_000;
const globalState = globalThis as unknown as {
  __sbRateLimitBuckets?: Map<string, MemoryBucket>;
  __sbRedisClient?: unknown;
  __sbRedisUrl?: string;
  __sbLastDbSweep?: number;
};

function getMemoryBuckets(): Map<string, MemoryBucket> {
  if (!globalState.__sbRateLimitBuckets) {
    globalState.__sbRateLimitBuckets = new Map();
  }
  return globalState.__sbRateLimitBuckets;
}

function pruneMemoryBuckets(buckets: Map<string, MemoryBucket>, now: number): void {
  for (const [k, v] of buckets.entries()) {
    const expired = (!v.blockedUntil && v.resetAt <= now) || (v.blockedUntil !== undefined && v.blockedUntil <= now && v.resetAt <= now);
    if (expired) {
      buckets.delete(k);
    }
  }
  while (buckets.size >= MAX_MEMORY_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockDurationMs: number
): RateLimitResult {
  const buckets = getMemoryBuckets();
  const now = Date.now();
  pruneMemoryBuckets(buckets, now);

  const existing = buckets.get(key);

  if (existing?.blockedUntil && existing.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.blockedUntil - now) / 1000)),
      resetAt: existing.blockedUntil,
      backend: 'memory',
    };
  }

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
      resetAt,
      backend: 'memory',
    };
  }

  // Refresh insertion order for LRU behavior
  buckets.delete(key);
  existing.count += 1;

  if (existing.count > limit) {
    existing.blockedUntil = now + blockDurationMs;
    buckets.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(blockDurationMs / 1000)),
      resetAt: existing.blockedUntil,
      backend: 'memory',
    };
  }

  buckets.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: 0,
    resetAt: existing.resetAt,
    backend: 'memory',
  };
}

interface RedisLike {
  eval(script: string, numkeys: number, ...args: (string | number)[]): Promise<unknown>;
  set(key: string, value: string, ...args: (string | number)[]): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
  keys(pattern: string): Promise<string[]>;
  quit(): Promise<string>;
}

const REDIS_RATE_LIMIT_LUA = `
local countKey = KEYS[1]
local blockKey = KEYS[2]
local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local blockMs = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl and blockTtl > 0 then
  return {0, 0, blockTtl}
end

local current = redis.call('INCR', countKey)
if current == 1 then
  redis.call('PEXPIRE', countKey, windowMs)
end

local winTtl = redis.call('PTTL', countKey)
if winTtl < 0 then
  redis.call('PEXPIRE', countKey, windowMs)
  winTtl = windowMs
end

if current > limit then
  redis.call('PSETEX', blockKey, blockMs, '1')
  return {0, 0, blockMs}
end

return {1, limit - current, winTtl}
`;

async function getRedisClient(): Promise<RedisLike | null> {
  const redisUrl = getEnvVar('REDIS_URL')?.trim();
  if (!redisUrl || isWorkersRuntime()) {
    return null;
  }

  if (globalState.__sbRedisClient && globalState.__sbRedisUrl === redisUrl) {
    return globalState.__sbRedisClient as RedisLike;
  }

  const ioredisMod = await import('ioredis');
  const RedisCtor = (ioredisMod as unknown as { default?: new (...args: unknown[]) => RedisLike }).default;
  if (!RedisCtor) return null;

  const client = new RedisCtor(redisUrl, {
    keyPrefix: 'sb:rl:',
    connectTimeout: 2000,
    commandTimeout: 2000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    lazyConnect: false,
    ...(redisUrl.startsWith('rediss://') ? { tls: { rejectUnauthorized: true } } : {}),
  });

  globalState.__sbRedisClient = client;
  globalState.__sbRedisUrl = redisUrl;
  return client;
}

export async function closeRateLimiter(): Promise<void> {
  const client = globalState.__sbRedisClient as RedisLike | undefined;
  globalState.__sbRedisClient = undefined;
  globalState.__sbRedisUrl = undefined;
  if (client && typeof client.quit === 'function') {
    await client.quit().catch(() => {});
  }
}

async function checkRedisRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockDurationMs: number
): Promise<RateLimitResult | null> {
  const client = await getRedisClient();
  if (!client) return null;

  const safeKey = key.replace(/\s+/g, '_').slice(0, 180);
  const res = (await client.eval(
    REDIS_RATE_LIMIT_LUA,
    2,
    `c:${safeKey}`,
    `b:${safeKey}`,
    limit,
    windowMs,
    blockDurationMs
  )) as [number, number, number];

  const allowed = Number(res[0]) === 1;
  const remaining = Math.max(0, Number(res[1]));
  const ttlMs = Math.max(1000, Number(res[2]));
  const resetAt = Date.now() + ttlMs;

  return {
    allowed,
    remaining,
    retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(ttlMs / 1000)),
    resetAt,
    backend: 'redis',
  };
}

async function checkRedisRestRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockDurationMs: number
): Promise<RateLimitResult | null> {
  const url = getEnvVar('UPSTASH_REDIS_REST_URL')?.trim();
  const token = getEnvVar('UPSTASH_REDIS_REST_TOKEN')?.trim();
  if (!url || !token) return null;

  const safeKey = key.replace(/\s+/g, '_').slice(0, 180);
  const countKey = `sb:rl:c:${safeKey}`;
  const blockKey = `sb:rl:b:${safeKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['PTTL', blockKey],
        ['INCR', countKey],
        ['PTTL', countKey],
      ]),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Redis REST status ${res.status}`);
    }

    const payload = (await res.json()) as Array<{ result?: number; error?: string }>;
    const blockTtl = Number(payload?.[0]?.result ?? -2);
    const count = Number(payload?.[1]?.result ?? 1);
    const winTtlRaw = Number(payload?.[2]?.result ?? -1);
    const now = Date.now();

    if (blockTtl > 0) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(blockTtl / 1000)),
        resetAt: now + blockTtl,
        backend: 'redis-rest',
      };
    }

    const postCommands: unknown[][] = [];
    let effectiveWinTtl = winTtlRaw;
    if (count === 1 || winTtlRaw < 0) {
      postCommands.push(['PEXPIRE', countKey, windowMs]);
      effectiveWinTtl = windowMs;
    }

    if (count > limit) {
      postCommands.push(['PSETEX', blockKey, blockDurationMs, '1']);
    }

    if (postCommands.length > 0) {
      const followController = new AbortController();
      const followTimer = setTimeout(() => followController.abort(), 2000);
      try {
        await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(postCommands),
          signal: followController.signal,
        });
      } finally {
        clearTimeout(followTimer);
      }
    }

    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(blockDurationMs / 1000)),
        resetAt: now + blockDurationMs,
        backend: 'redis-rest',
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: 0,
      resetAt: now + Math.max(1000, effectiveWinTtl),
      backend: 'redis-rest',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function sweepExpiredDbBucketsIfNeeded(now: Date): Promise<void> {
  const nowMs = now.getTime();
  if (globalState.__sbLastDbSweep && nowMs - globalState.__sbLastDbSweep < 5 * 60 * 1000) {
    return;
  }
  globalState.__sbLastDbSweep = nowMs;
  await prisma.rateLimitBucket
    .deleteMany({
      where: {
        windowResetAt: { lte: now },
        OR: [{ blockedUntil: null }, { blockedUntil: { lte: now } }],
      },
    })
    .catch(() => {});
}

async function checkDatabaseRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockDurationMs: number
): Promise<RateLimitResult> {
  const now = new Date();
  const nowMs = now.getTime();
  const bucketKey = key.slice(0, 200);

  void sweepExpiredDbBucketsIfNeeded(now);

  const existing = await prisma.rateLimitBucket.findUnique({
    where: { bucketKey },
  });

  if (existing?.blockedUntil && existing.blockedUntil.getTime() > nowMs) {
    const blockedUntilMs = existing.blockedUntil.getTime();
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000)),
      resetAt: blockedUntilMs,
      backend: 'database',
    };
  }

  if (!existing || existing.windowResetAt.getTime() <= nowMs) {
    const nextReset = new Date(nowMs + windowMs);
    await prisma.rateLimitBucket.upsert({
      where: { bucketKey },
      create: {
        bucketKey,
        count: 1,
        windowResetAt: nextReset,
        blockedUntil: null,
      },
      update: {
        count: 1,
        windowResetAt: nextReset,
        blockedUntil: null,
      },
    });

    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
      resetAt: nextReset.getTime(),
      backend: 'database',
    };
  }

  const updated = await prisma.rateLimitBucket.update({
    where: { bucketKey },
    data: { count: { increment: 1 } },
  });

  if (updated.count > limit) {
    const blockedUntil = new Date(nowMs + blockDurationMs);
    await prisma.rateLimitBucket.update({
      where: { bucketKey },
      data: { blockedUntil },
    });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(blockDurationMs / 1000)),
      resetAt: blockedUntil.getTime(),
      backend: 'database',
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - updated.count),
    retryAfterSeconds: 0,
    resetAt: existing.windowResetAt.getTime(),
    backend: 'database',
  };
}

function getPreferredBackendMode(): 'redis' | 'redis-rest' | 'database' | 'memory' | 'auto' {
  const configured = getEnvVar('RATE_LIMIT_BACKEND')?.trim().toLowerCase();
  if (configured === 'redis' || configured === 'redis-rest' || configured === 'database' || configured === 'memory') {
    return configured;
  }
  return 'auto';
}

export async function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 10 * 60 * 1000,
  blockDurationMs = 15 * 60 * 1000
): Promise<RateLimitResult> {
  const prod = isProductionRuntime();
  const mode = getPreferredBackendMode();

  // Never allow process-local memory rate limiting in production
  if (mode === 'memory' && !prod) {
    return checkMemoryRateLimit(key, limit, windowMs, blockDurationMs);
  }

  const hasRedisUrl = Boolean(getEnvVar('REDIS_URL')?.trim()) && !isWorkersRuntime();
  const hasRedisRest = Boolean(
    getEnvVar('UPSTASH_REDIS_REST_URL')?.trim() && getEnvVar('UPSTASH_REDIS_REST_TOKEN')?.trim()
  );

  // 1. Try Redis REST if configured
  if ((mode === 'auto' || mode === 'redis-rest') && hasRedisRest) {
    try {
      const restResult = await checkRedisRestRateLimit(key, limit, windowMs, blockDurationMs);
      if (restResult) return restResult;
    } catch (err) {
      console.error('[RateLimit] Redis REST error:', err instanceof Error ? err.message : 'unknown');
      if (mode === 'redis-rest' && prod && getEnvVar('RATE_LIMIT_DB_FALLBACK') !== 'true') {
        return failClosedResult();
      }
    }
  }

  // 2. Try Node TCP Redis if configured
  if ((mode === 'auto' || mode === 'redis') && hasRedisUrl) {
    try {
      const redisResult = await checkRedisRateLimit(key, limit, windowMs, blockDurationMs);
      if (redisResult) return redisResult;
    } catch (err) {
      console.error('[RateLimit] Redis error:', err instanceof Error ? err.message : 'unknown');
      if (mode === 'redis' && prod && getEnvVar('RATE_LIMIT_DB_FALLBACK') !== 'true') {
        return failClosedResult();
      }
    }
  }

  // 3. Shared DB bucket (PostgreSQL / Cloudflare D1)
  if (mode === 'database' || mode === 'auto' || getEnvVar('RATE_LIMIT_DB_FALLBACK') === 'true') {
    try {
      return await checkDatabaseRateLimit(key, limit, windowMs, blockDurationMs);
    } catch (err) {
      console.error('[RateLimit] Database rate limit backend error:', err instanceof Error ? err.message : 'unknown');
      if (prod) {
        return failClosedResult();
      }
    }
  }

  // 4. In production, NEVER silently disable rate limiting or use process-local Map
  if (prod) {
    return failClosedResult();
  }

  return checkMemoryRateLimit(key, limit, windowMs, blockDurationMs);
}

export async function checkProfileRateLimit(
  profile: RateLimitProfile,
  identifier: string
): Promise<RateLimitResult> {
  return checkRateLimit(
    `${profile.name}:${identifier}`,
    profile.limit,
    profile.windowMs,
    profile.blockDurationMs
  );
}

function failClosedResult(): RateLimitResult {
  const retrySeconds = 60;
  return {
    allowed: false,
    remaining: 0,
    retryAfterSeconds: retrySeconds,
    resetAt: Date.now() + retrySeconds * 1000,
    backend: 'unavailable',
    unavailable: true,
  };
}

export function createRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}

/**
 * Shared atomic single-use token claim (for Turnstile replay defense).
 * Returns true if claimed fresh, false if already used.
 * Fails closed (`false`) if production backing store fails.
 */
export async function claimOneTimeToken(
  namespace: string,
  tokenHash: string,
  ttlMs = 5 * 60 * 1000
): Promise<{ claimed: boolean; unavailable?: boolean }> {
  const prod = isProductionRuntime();
  const replayKey = `replay:${namespace}:${tokenHash}`;
  const hasRedisUrl = Boolean(getEnvVar('REDIS_URL')?.trim()) && !isWorkersRuntime();
  const hasRedisRest = Boolean(
    getEnvVar('UPSTASH_REDIS_REST_URL')?.trim() && getEnvVar('UPSTASH_REDIS_REST_TOKEN')?.trim()
  );

  if (hasRedisRest) {
    try {
      const url = getEnvVar('UPSTASH_REDIS_REST_URL')!.trim().replace(/\/+$/, '');
      const token = getEnvVar('UPSTASH_REDIS_REST_TOKEN')!.trim();
      const res = await fetch(`${url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', `sb:${replayKey}`, '1', 'PX', ttlMs, 'NX']]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: string | null }>;
        return { claimed: data?.[0]?.result === 'OK' };
      }
    } catch {
      if (prod && getEnvVar('RATE_LIMIT_DB_FALLBACK') !== 'true') {
        return { claimed: false, unavailable: true };
      }
    }
  }

  if (hasRedisUrl) {
    try {
      const client = await getRedisClient();
      if (client) {
        const res = await client.set(replayKey, '1', 'PX', ttlMs, 'NX');
        return { claimed: res === 'OK' };
      }
    } catch {
      if (prod && getEnvVar('RATE_LIMIT_DB_FALLBACK') !== 'true') {
        return { claimed: false, unavailable: true };
      }
    }
  }

  try {
    const now = new Date();
    const existing = await prisma.rateLimitBucket.findUnique({ where: { bucketKey: replayKey } });
    if (existing && existing.windowResetAt.getTime() > now.getTime()) {
      return { claimed: false };
    }
    const expiresAt = new Date(now.getTime() + ttlMs);
    if (!existing) {
      try {
        await prisma.rateLimitBucket.create({
          data: {
            bucketKey: replayKey,
            count: 1,
            windowResetAt: expiresAt,
          },
        });
        return { claimed: true };
      } catch {
        // Concurrent insert won the unique primary key race
        return { claimed: false };
      }
    }
    await prisma.rateLimitBucket.update({
      where: { bucketKey: replayKey },
      data: { count: 1, windowResetAt: expiresAt },
    });
    return { claimed: true };
  } catch {
    if (prod) {
      return { claimed: false, unavailable: true };
    }
  }

  // Non-prod memory fallback
  const buckets = getMemoryBuckets();
  const now = Date.now();
  pruneMemoryBuckets(buckets, now);
  const existing = buckets.get(replayKey);
  if (existing && existing.resetAt > now) {
    return { claimed: false };
  }
  buckets.set(replayKey, { count: 1, resetAt: now + ttlMs });
  return { claimed: true };
}

export async function resetRateLimit(key: string): Promise<void> {
  getMemoryBuckets().delete(key);

  if (Boolean(getEnvVar('REDIS_URL')?.trim()) && !isWorkersRuntime()) {
    try {
      const client = await getRedisClient();
      const safeKey = key.replace(/\s+/g, '_').slice(0, 180);
      await client?.del(`c:${safeKey}`, `b:${safeKey}`);
    } catch {
      // Ignore cleanup errors outside runtime checks
    }
  }

  await prisma.rateLimitBucket
    .deleteMany({ where: { bucketKey: key.slice(0, 200) } })
    .catch(() => {});
}

export async function clearAllRateLimits(): Promise<void> {
  getMemoryBuckets().clear();
  if (isProductionRuntime()) return;

  if (Boolean(getEnvVar('REDIS_URL')?.trim()) && !isWorkersRuntime()) {
    try {
      const client = await getRedisClient();
      if (client) {
        const keys = await client.keys('*');
        if (keys.length > 0) {
          await client.del(...keys.map((k) => k.replace(/^sb:rl:/, '')));
        }
      }
    } catch {
      // Ignore in test teardown
    }
  }

  await prisma.rateLimitBucket.deleteMany().catch(() => {});
}
