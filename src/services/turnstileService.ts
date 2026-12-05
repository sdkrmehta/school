import { getEnvVar, isProductionRuntime } from '../lib/runtimeEnv';
import { claimOneTimeToken } from '../lib/rateLimit';
import { sha256Hex } from './cryptoService';

/**
 * Cloudflare Turnstile Verification Service
 *
 * Security invariants:
 * - Fail closed in production when secret is missing, invalid, or Cloudflare is unreachable.
 * - Development bypass is permitted ONLY in non-production when TURNSTILE_DEV_BYPASS=true.
 * - Validates server-side response, action binding, allowed hostnames, and prevents replay.
 * - Never exposes Turnstile secret keys or submitted tokens in responses or logs.
 */

export interface TurnstileVerificationOptions {
  expectedAction?: string;
}

export interface TurnstileVerificationResult {
  success: boolean;
  error?: string;
  code?:
    | 'TURNSTILE_UNCONFIGURED'
    | 'TURNSTILE_MISSING_TOKEN'
    | 'TURNSTILE_INVALID_TOKEN'
    | 'TURNSTILE_EXPIRED_OR_REUSED'
    | 'TURNSTILE_ACTION_MISMATCH'
    | 'TURNSTILE_HOSTNAME_MISMATCH'
    | 'TURNSTILE_NETWORK_ERROR'
    | 'TURNSTILE_REJECTED';
  status?: number;
}

interface SiteverifyPayload {
  success?: boolean;
  action?: string;
  hostname?: string;
  'error-codes'?: string[];
}

function getAllowedTurnstileHostnames(): string[] {
  const configured = getEnvVar('TURNSTILE_ALLOWED_HOSTNAMES')?.trim();
  if (configured) {
    return configured
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
  }
  const siteUrl = getEnvVar('PUBLIC_SITE_URL')?.trim();
  if (siteUrl) {
    try {
      const host = new URL(siteUrl).hostname.toLowerCase();
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return [host];
      }
    } catch {
      // Ignore invalid URL here; configValidation handles startup checks
    }
  }
  return [];
}

function isPlaceholderSecret(secret: string): boolean {
  const lower = secret.toLowerCase();
  return (
    lower.includes('placeholder') ||
    lower.includes('changeme') ||
    lower.includes('replace-with') ||
    lower === '1x0000000000000000000000000000000aa'
  );
}

export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp?: string,
  options: TurnstileVerificationOptions = {}
): Promise<TurnstileVerificationResult> {
  const isProd = isProductionRuntime();
  const secretKey = getEnvVar('CLOUDFLARE_TURNSTILE_SECRET_KEY')?.trim();
  const explicitDevBypass = getEnvVar('TURNSTILE_DEV_BYPASS') === 'true';

  if (isProd && explicitDevBypass) {
    console.error('[Turnstile] CRITICAL: TURNSTILE_DEV_BYPASS is forbidden in production. Failing closed.');
    return {
      success: false,
      error: 'Security verification service configuration error.',
      code: 'TURNSTILE_UNCONFIGURED',
      status: 503,
    };
  }

  // Explicit development-only bypass (never allowed in production, and only when configured)
  if (!isProd && explicitDevBypass) {
    if (token && token.length > 2048) {
      return {
        success: false,
        error: 'Invalid verification token format.',
        code: 'TURNSTILE_INVALID_TOKEN',
        status: 400,
      };
    }
    return { success: true };
  }

  if (!secretKey || isPlaceholderSecret(secretKey)) {
    console.error('[Turnstile] Verification blocked: CLOUDFLARE_TURNSTILE_SECRET_KEY is not configured.');
    return {
      success: false,
      error: 'Security verification service is unavailable. Please try again later.',
      code: 'TURNSTILE_UNCONFIGURED',
      status: isProd ? 503 : 503,
    };
  }

  if (!token || typeof token !== 'string' || !token.trim()) {
    return {
      success: false,
      error: 'Security check (CAPTCHA) token is required.',
      code: 'TURNSTILE_MISSING_TOKEN',
      status: 400,
    };
  }

  const normalizedToken = token.trim();
  if (normalizedToken.length > 2048 || /[\s\r\n\0]/.test(normalizedToken)) {
    return {
      success: false,
      error: 'Invalid verification token format.',
      code: 'TURNSTILE_INVALID_TOKEN',
      status: 400,
    };
  }

  // Atomic single-use replay guard (300s Cloudflare token validity window)
  const tokenDigest = await sha256Hex(normalizedToken);
  const claim = await claimOneTimeToken('turnstile', tokenDigest, 5 * 60 * 1000);
  if (claim.unavailable) {
    return {
      success: false,
      error: 'Security verification store is temporarily unavailable.',
      code: 'TURNSTILE_NETWORK_ERROR',
      status: 503,
    };
  }
  if (!claim.claimed) {
    return {
      success: false,
      error: 'Security check expired or was already submitted. Please complete the check again.',
      code: 'TURNSTILE_EXPIRED_OR_REUSED',
      status: 400,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secretKey);
    formData.append('response', normalizedToken);
    if (remoteIp) {
      formData.append('remoteip', remoteIp);
    }

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error(`[Turnstile] Upstream verification HTTP ${response.status}.`);
      return {
        success: false,
        error: 'Unable to complete security check. Please try again.',
        code: 'TURNSTILE_NETWORK_ERROR',
        status: 503,
      };
    }

    const data = (await response.json()) as SiteverifyPayload;
    if (!data || data.success !== true) {
      const errorCodes = Array.isArray(data?.['error-codes']) ? data['error-codes'] : [];

      if (errorCodes.includes('missing-input-secret') || errorCodes.includes('invalid-input-secret')) {
        console.error('[Turnstile] Server rejected Turnstile secret configuration.');
        return {
          success: false,
          error: 'Security verification service is misconfigured.',
          code: 'TURNSTILE_UNCONFIGURED',
          status: 503,
        };
      }

      if (errorCodes.includes('timeout-or-duplicate')) {
        return {
          success: false,
          error: 'Security verification expired or was already used. Please verify again.',
          code: 'TURNSTILE_EXPIRED_OR_REUSED',
          status: 400,
        };
      }

      if (errorCodes.includes('invalid-input-response') || errorCodes.includes('bad-request')) {
        return {
          success: false,
          error: 'CAPTCHA verification was invalid. Please try again.',
          code: 'TURNSTILE_INVALID_TOKEN',
          status: 400,
        };
      }

      return {
        success: false,
        error: 'CAPTCHA verification failed. Please retry the security check.',
        code: 'TURNSTILE_REJECTED',
        status: 400,
      };
    }

    if (options.expectedAction && data.action && data.action !== options.expectedAction) {
      return {
        success: false,
        error: 'CAPTCHA verification action mismatch. Please reload and try again.',
        code: 'TURNSTILE_ACTION_MISMATCH',
        status: 400,
      };
    }

    const allowedHosts = getAllowedTurnstileHostnames();
    if (isProd && allowedHosts.length > 0) {
      const returnedHost = data.hostname?.trim().toLowerCase();
      if (!returnedHost || !allowedHosts.includes(returnedHost)) {
        console.warn('[Turnstile] Rejected token issued for untrusted hostname.');
        return {
          success: false,
          error: 'CAPTCHA verification domain mismatch.',
          code: 'TURNSTILE_HOSTNAME_MISMATCH',
          status: 400,
        };
      }
    }

    return { success: true };
  } catch (err) {
    console.error('[Turnstile] Verification network error:', err instanceof Error ? err.message : 'unknown');
    return {
      success: false,
      error: 'Unable to contact security verification service. Please try again.',
      code: 'TURNSTILE_NETWORK_ERROR',
      status: 503,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
