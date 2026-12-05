import type { APIRoute } from 'astro';
import { errorResponse, getClientIp, jsonResponse, parseJsonRequest } from '../../../../lib/http';
import {
  RATE_LIMIT_PROFILES,
  checkProfileRateLimit,
  createRateLimitHeaders,
} from '../../../../lib/rateLimit';
import { passkeyAuthOptionsSchema } from '../../../../lib/validation';
import { startPasskeyAuthentication } from '../../../../services/webauthnService';

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ipAddress = getClientIp(request, clientAddress || '127.0.0.1', clientAddress);

  const limit = await checkProfileRateLimit(RATE_LIMIT_PROFILES.authPasskey, `opt:${ipAddress}`);
  if (!limit.allowed) {
    return errorResponse(
      limit.unavailable ? 'Rate limiter unavailable.' : 'Too many passkey sign-in attempts.',
      limit.unavailable ? 503 : 429,
      createRateLimitHeaders(limit)
    );
  }

  const parsed = await parseJsonRequest(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = passkeyAuthOptionsSchema.safeParse(parsed.data);
  if (!validated.success) {
    return errorResponse('Invalid passkey request.', 400);
  }

  const result = await startPasskeyAuthentication({
    email: validated.data.email || undefined,
    request,
    ipAddress,
  });

  return jsonResponse(
    {
      success: true,
      options: result.options,
      challengeToken: result.challengeToken,
    },
    200,
    createRateLimitHeaders(limit)
  );
};
