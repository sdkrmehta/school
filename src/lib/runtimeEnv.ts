import { AsyncLocalStorage } from 'node:async_hooks';
import { env as cloudflareEnv } from 'cloudflare:workers';

/**
 * Minimal typed surface for Cloudflare D1 bindings passed to `@prisma/adapter-d1`
 * without requiring `@cloudflare/workers-types` globals across Node/Vitest builds.
 */
export interface D1DatabaseLike {
  prepare(query: string): unknown;
  dump(): Promise<ArrayBuffer>;
  batch<T = unknown>(statements: unknown[]): Promise<T[]>;
  exec(query: string): Promise<unknown>;
}

export interface RuntimeEnvStore {
  env?: Record<string, unknown>;
}

const runtimeStorage = new AsyncLocalStorage<RuntimeEnvStore>();

export function runWithRuntimeEnv<T>(
  env: Record<string, unknown> | undefined,
  fn: () => Promise<T> | T
): Promise<T> | T {
  return runtimeStorage.run({ env }, fn);
}

export function getRuntimeEnv(): Record<string, unknown> | undefined {
  return runtimeStorage.getStore()?.env;
}

function getCloudflareWorkersEnv(): Record<string, unknown> | undefined {
  if (cloudflareEnv && typeof cloudflareEnv === 'object' && Object.keys(cloudflareEnv).length > 0) {
    return cloudflareEnv as Record<string, unknown>;
  }
  return undefined;
}

export function getEnvVar(key: string): string | undefined {
  const storeEnv = getRuntimeEnv();
  if (storeEnv && typeof storeEnv[key] === 'string') {
    return storeEnv[key] as string;
  }

  const cfEnv = getCloudflareWorkersEnv();
  if (cfEnv && typeof cfEnv[key] === 'string') {
    return cfEnv[key] as string;
  }

  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }

  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  if (metaEnv && typeof metaEnv[key] === 'string') {
    return metaEnv[key] as string;
  }

  return undefined;
}

export function getDatabaseBinding(): D1DatabaseLike | undefined {
  const storeEnv = getRuntimeEnv();
  if (storeEnv && storeEnv.DB && typeof (storeEnv.DB as D1DatabaseLike).prepare === 'function') {
    return storeEnv.DB as D1DatabaseLike;
  }
  const cfEnv = getCloudflareWorkersEnv();
  if (cfEnv && cfEnv.DB && typeof (cfEnv.DB as D1DatabaseLike).prepare === 'function') {
    return cfEnv.DB as D1DatabaseLike;
  }
  return undefined;
}

export function isWorkersRuntime(): boolean {
  if (getDatabaseBinding()) return true;
  if (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers') {
    return true;
  }
  return false;
}

export function isTestRuntime(): boolean {
  if (typeof process !== 'undefined' && process.env) {
    if (process.env.NODE_ENV === 'test') return true;
    if (process.env.NODE_ENV !== 'production' && Boolean(process.env.VITEST)) {
      return true;
    }
  }
  return false;
}

export function isProductionRuntime(): boolean {
  const envName = getEnvVar('ENVIRONMENT')?.toLowerCase();
  const nodeEnv = getEnvVar('NODE_ENV')?.toLowerCase();

  if (envName === 'production' || nodeEnv === 'production') {
    return true;
  }

  if (envName === 'development' || envName === 'test' || nodeEnv === 'development' || nodeEnv === 'test') {
    return false;
  }

  if (typeof process !== 'undefined' && process.env?.VITEST) {
    return false;
  }

  // Fallback for built production bundles when NODE_ENV/ENVIRONMENT is explicitly unset
  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  if (metaEnv?.PROD === true && !metaEnv?.DEV) {
    return true;
  }

  return false;
}
