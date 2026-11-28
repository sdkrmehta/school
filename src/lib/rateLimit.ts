/**
 * Bounded in-memory sliding-window rate limiter for login and public form protection.
 */

interface RateBucket {
  timestamps: number[];
  blockedUntil?: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __sbRateLimitBuckets: Map<string, RateBucket> | undefined;
}

const buckets: Map<string, RateBucket> =
  globalThis.__sbRateLimitBuckets || (globalThis.__sbRateLimitBuckets = new Map<string, RateBucket>());
const MAX_BUCKETS = 10_000;

function pruneBuckets(now: number, maxWindowMs: number) {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const [key, bucket] of buckets.entries()) {
    const recent = bucket.timestamps.filter((t) => now - t < maxWindowMs);
    if (recent.length === 0 && (!bucket.blockedUntil || bucket.blockedUntil <= now)) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockDurationMs = windowMs
): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now, windowMs);

  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  if (bucket.blockedUntil && bucket.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)),
    };
  }

  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= limit) {
    bucket.blockedUntil = now + blockDurationMs;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(blockDurationMs / 1000)),
    };
  }

  bucket.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

export function clearAllRateLimits(): void {
  buckets.clear();
}
