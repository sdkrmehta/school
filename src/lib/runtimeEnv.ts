/**
 * Per-request Cloudflare Workers runtime environment bridge via AsyncLocalStorage,
 * falling back transparently to process.env in Node.js dev/test/Docker environments.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import type { D1Database } from '@cloudflare/workers-types';

export interface RuntimeEnvStore {
  env?: Record<string, unknown>;
}

const runtimeStorage = new AsyncLocalStorage<RuntimeEnvStore>();

export function runWithRuntimeEnv<T>(
  env: Record<string, unknown> | undefined,
  fn: () => T
): T {
  return runtimeStorage.run({ env }, fn);
}

export function getRuntimeEnv(): Record<string, unknown> | undefined {
  return runtimeStorage.getStore()?.env;
}

export function getEnvVar(key: string): string | undefined {
  const cfVal = runtimeStorage.getStore()?.env?.[key];
  if (typeof cfVal === 'string') {
    return cfVal;
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }
  return undefined;
}

export function getDatabaseBinding(): D1Database | undefined {
  const db = runtimeStorage.getStore()?.env?.DB;
  if (db && typeof db === 'object' && 'prepare' in db) {
    return db as D1Database;
  }
  return undefined;
}

export function isProductionRuntime(): boolean {
  const nodeEnv = getEnvVar('NODE_ENV')?.trim().toLowerCase();
  if (nodeEnv === 'development' || nodeEnv === 'test') {
    return false;
  }
  if (nodeEnv === 'production') {
    return true;
  }
  return Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD) || Boolean(getDatabaseBinding());
}
