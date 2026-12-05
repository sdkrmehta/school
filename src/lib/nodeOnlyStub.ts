/**
 * Stub for Node-only native/socket packages (`argon2`, `ioredis`) when bundling
 * for Cloudflare Workers (`@astrojs/cloudflare`), where WebCrypto & REST/D1 are used instead.
 */
export const IS_NODE_STUB = true;
export const argon2id = 2;
export async function hash(): Promise<string> {
  throw new Error('Native argon2 is unavailable in Cloudflare Workers runtime.');
}
export async function verify(): Promise<boolean> {
  throw new Error('Native argon2 is unavailable in Cloudflare Workers runtime.');
}
export function needsRehash(): boolean {
  return false;
}

export default class NodeOnlyRedisStub {
  constructor() {
    throw new Error('TCP ioredis is unavailable in Cloudflare Workers runtime; use REDIS_REST_URL or database rate limiting.');
  }
}
