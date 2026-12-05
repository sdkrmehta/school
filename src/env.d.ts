/// <reference types="astro/client" />

type CloudflareRuntime = import('@astrojs/cloudflare').Runtime;
type D1Database = import('./lib/runtimeEnv').D1DatabaseLike;

interface Env {
  DB?: D1Database;
  SESSION_SECRET?: string;
  DATA_ENCRYPTION_KEY?: string;
  MFA_ENCRYPTION_KEY?: string;
  PUBLIC_SITE_URL?: string;
  ALLOWED_ORIGINS?: string;
  TRUST_PROXY?: string;
  TRUSTED_PROXY_HOPS?: string;
  TRUST_CLOUDFLARE_HEADERS?: string;
  ALLOW_INSECURE_LOCAL_HTTP?: string;
  RESEND_API_KEY?: string;
  SENDER_EMAIL?: string;
  NOTIFICATION_EMAIL?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  CLOUDFLARE_TURNSTILE_SECRET_KEY?: string;
  PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY?: string;
  TURNSTILE_ALLOWED_HOSTNAMES?: string;
  TURNSTILE_DEV_BYPASS?: string;
  REDIS_URL?: string;
  REDIS_REST_URL?: string;
  REDIS_REST_TOKEN?: string;
  RATE_LIMIT_BACKEND?: string;
  REQUIRE_SUPER_ADMIN_MFA?: string;
  ENQUIRY_RETENTION_DAYS?: string;
  AUDIT_LOG_RETENTION_DAYS?: string;
  [key: string]: unknown;
}

declare module 'cloudflare:workers' {
  export const env: Env;
}

declare namespace App {
  interface Locals extends Partial<CloudflareRuntime> {
    cspNonce?: string;
  }
}
