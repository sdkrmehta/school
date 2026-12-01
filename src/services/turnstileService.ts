import { getEnvVar } from '../lib/runtimeEnv';

/**
 * Cloudflare Turnstile server-side verification helper.
 */

export interface TurnstileVerificationResult {
  success: boolean;
  error?: string;
}

export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string
): Promise<TurnstileVerificationResult> {
  const secretKey = getEnvVar('CLOUDFLARE_TURNSTILE_SECRET_KEY')?.trim();

  // When Turnstile is not configured, verification is disabled in dev/self-hosted setups
  if (!secretKey) {
    return { success: true };
  }

  if (!token || !token.trim()) {
    return {
      success: false,
      error: 'Please complete the human verification challenge before submitting.',
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secretKey);
    formData.set('response', token.trim());
    if (remoteIp && remoteIp !== '127.0.0.1') {
      formData.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { success: false, error: 'Verification service unavailable. Please try again.' };
    }

    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { success: false, error: 'Human verification failed. Please refresh and try again.' };
    }

    return { success: true };
  } catch {
    return { success: false, error: 'Verification request timed out. Please try again.' };
  }
}
