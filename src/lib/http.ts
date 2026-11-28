/**
 * Shared HTTP request parsing, safe response helpers, and URL sanitization.
 */

export const DEFAULT_MAX_JSON_BYTES = 32 * 1024; // 32 KB

export function jsonResponse(payload: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

export function errorResponse(error: string, status = 400, extraHeaders: Record<string, string> = {}): Response {
  return jsonResponse({ success: false, error }, status, extraHeaders);
}

export type ParsedJsonResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; response: Response };

/**
 * Safely parses a JSON request body enforcing Content-Type, byte-size cap, and malformed JSON -> 400.
 */
export async function parseJsonRequest<T = unknown>(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BYTES
): Promise<ParsedJsonResult<T>> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return {
      ok: false,
      response: errorResponse('Content-Type must be application/json.', 415),
    };
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        response: errorResponse('Request payload exceeds allowed size.', 413),
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: errorResponse('Unable to read request body.', 400),
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: errorResponse('Request payload exceeds allowed size.', 413),
    };
  }

  try {
    const parsed = JSON.parse(rawText) as T;
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: errorResponse('JSON body must be an object.', 400),
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: errorResponse('Invalid JSON request payload.', 400),
    };
  }
}

/**
 * Extracts client IP safely, trusting proxy headers only when TRUST_PROXY=true.
 */
export function getClientIp(request: Request | null | undefined, fallback = '127.0.0.1'): string {
  if (!request) return fallback;
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
      const parts = forwarded
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        return parts[0].slice(0, 64);
      }
    }
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp.slice(0, 64);
  }
  return fallback;
}

/**
 * Validates href URLs against safe protocols (http, https, or local relative /path).
 * Rejects javascript:, data:, vbscript:, and protocol-relative // URLs.
 */
export function isSafeHref(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !/[\r\n\0]/.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
