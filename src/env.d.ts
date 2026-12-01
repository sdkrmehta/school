/// <reference types="astro/client" />

type CloudflareRuntime = import('@astrojs/cloudflare').Runtime<Env>;
type D1Database = import('@cloudflare/workers-types').D1Database;

interface Env {
  DB?: D1Database;
  SESSION_SECRET?: string;
  PUBLIC_SITE_URL?: string;
  TRUST_PROXY?: string;
  ALLOW_INSECURE_LOCAL_HTTP?: string;
  RESEND_API_KEY?: string;
  SENDER_EMAIL?: string;
  NOTIFICATION_EMAIL?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  CLOUDFLARE_TURNSTILE_SECRET_KEY?: string;
  PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY?: string;
  [key: string]: unknown;
}

declare namespace App {
  interface Locals extends Partial<CloudflareRuntime> {}
}
