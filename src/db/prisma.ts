/**
 * Dual-runtime Prisma Client bridge:
 * - Cloudflare Pages / Workers: uses @prisma/adapter-d1 with the per-request env.DB binding.
 * - Local Node.js / Vitest / Docker: falls back cleanly to standard PrismaClient + DATABASE_URL.
 */

import { PrismaClient } from '@prisma/client';
import { PrismaD1 } from '@prisma/adapter-d1';
import { getDatabaseBinding, getEnvVar } from '../lib/runtimeEnv';

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

const d1ClientCache = new WeakMap<object, PrismaClient>();

export function getPrismaClient(): PrismaClient {
  const d1Binding = getDatabaseBinding();
  if (d1Binding) {
    let client = d1ClientCache.get(d1Binding);
    if (!client) {
      const adapter = new PrismaD1(d1Binding as any);
      client = new PrismaClient({ adapter } as any);
      d1ClientCache.set(d1Binding, client);
    }
    return client;
  }

  const isWorkersRuntime =
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== 'undefined' ||
    (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers');
  if (isWorkersRuntime) {
    throw new Error(
      'Cloudflare D1 binding "DB" is not configured. Attach a D1 database binding named "DB" in wrangler.toml.'
    );
  }

  const dbUrl = getEnvVar('DATABASE_URL')?.trim();
  if (!dbUrl) {
    throw new Error(
      'Database connection is not configured. Attach a Cloudflare D1 binding named "DB" or set DATABASE_URL.'
    );
  }

  if (globalThis.__prismaClient) {
    return globalThis.__prismaClient;
  }

  const isDev = getEnvVar('NODE_ENV') === 'development';
  const nodeClient = new PrismaClient({
    log: isDev ? ['warn', 'error'] : ['error'],
  });

  if (getEnvVar('NODE_ENV') !== 'production') {
    globalThis.__prismaClient = nodeClient;
  }

  return nodeClient;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    if (prop === 'then') return undefined;
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export default prisma;
