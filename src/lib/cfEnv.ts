import { env as workersEnv } from 'cloudflare:workers';

export function getCloudflareEnv(): Record<string, unknown> | undefined {
  if (workersEnv && typeof workersEnv === 'object' && Object.keys(workersEnv).length > 0) {
    return workersEnv as Record<string, unknown>;
  }
  return undefined;
}
