import { getEnvVar, isWorkersRuntime } from './runtimeEnv';
import { isSafeHref } from './urlSafety';

export { isSafeHref };

/**
 * Shared HTTP / Request Utilities
 */

export const DEFAULT_MAX_JSON_BYTES = 32 * 1024; // 32 KB

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function jsonResponse(payload: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export function jsonWithCookies(
  payload: unknown,
  status = 200,
  cookies: string[] = [],
  extraHeaders: Record<string, string> = {}
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  for (const cookieStr of cookies) {
    headers.append('Set-Cookie', cookieStr);
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

export function errorResponse(error: string, status = 400, extraHeaders: Record<string, string> = {}): Response {
  return jsonResponse({ error }, status, extraHeaders);
}

export type ParsedJsonResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; response: Response };

function sanitizeParsedJson(value: unknown, depth = 0): unknown {
  if (depth > 20 || value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeParsedJson(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) continue;
    out[key] = sanitizeParsedJson(val, depth + 1);
  }
  return out;
}

export async function parseJsonRequest<T = unknown>(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BYTES,
  options: { requireJsonContentType?: boolean } = {}
): Promise<ParsedJsonResult<T>> {
  const { requireJsonContentType = true } = options;

  if (requireJsonContentType) {
    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        response: errorResponse('Unsupported Content-Type. Expected application/json.', 415),
      };
    }
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (!Number.isFinite(declaredLength) || declaredLength < 0) {
      return { ok: false, response: errorResponse('Invalid Content-Length header.', 400) };
    }
    if (declaredLength > maxBytes) {
      return { ok: false, response: errorResponse('Request payload is too large.', 413) };
    }
  }

  try {
    let raw = '';
    if (request.body && typeof request.body.getReader === 'function') {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return { ok: false, response: errorResponse('Request payload is too large.', 413) };
          }
          chunks.push(value);
        }
      }

      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      raw = new TextDecoder().decode(merged);
    } else {
      raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > maxBytes) {
        return { ok: false, response: errorResponse('Request payload is too large.', 413) };
      }
    }

    if (!raw || !raw.trim()) {
      return { ok: false, response: errorResponse('Request body is required.', 400) };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, response: errorResponse('JSON body must be an object.', 400) };
    }

    return { ok: true, data: sanitizeParsedJson(parsed) as T };
  } catch {
    return { ok: false, response: errorResponse('Malformed JSON body.', 400) };
  }
}

export function isValidIpAddress(candidate: string | null | undefined): boolean {
  if (!candidate) return false;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 64) return false;

  // Reject whitespace or HTTP header smuggling chars
  if (/[\s,;'"<>]/.test(trimmed)) return false;

  // IPv4 strict check (0-255 octets)
  const ipv4Parts = trimmed.split('.');
  if (ipv4Parts.length === 4) {
    return ipv4Parts.every((part) => {
      if (!/^\d{1,3}$/.test(part)) return false;
      const num = Number(part);
      return num >= 0 && num <= 255;
    });
  }

  // IPv6 check (with optional zone stripped for link-local)
  const withoutZone = trimmed.split('%')[0];
  if (withoutZone.includes(':') && /^[0-9a-fA-F:]+$/.test(withoutZone)) {
    const colonCount = (withoutZone.match(/:/g) || []).length;
    return colonCount >= 2 && colonCount <= 7;
  }

  return false;
}

function cleanIpToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;

  // Strip IPv6 brackets and port (e.g. "[2001:db8::1]:443" -> "2001:db8::1")
  if (value.startsWith('[')) {
    const closing = value.indexOf(']');
    if (closing > 1) {
      value = value.slice(1, closing);
    }
  } else {
    // Strip IPv4 :port if single colon
    const colonParts = value.split(':');
    if (colonParts.length === 2 && colonParts[0].includes('.') && /^\d+$/.test(colonParts[1])) {
      value = colonParts[0];
    }
  }

  return isValidIpAddress(value) ? value : null;
}

function getTrustedProxyHops(): number {
  const parsed = Number.parseInt(getEnvVar('TRUST_PROXY_HOPS') || '1', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 10);
}

function isPeerInTrustedProxyList(directPeerIp: string | null): boolean {
  const allowList = getEnvVar('TRUSTED_PROXY_IPS')?.trim();
  if (!allowList) return true;
  if (!directPeerIp) return false;
  const allowed = allowList
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return allowed.includes(directPeerIp);
}

/**
 * Extracts validated client IP using trusted proxy configuration.
 * - On Cloudflare Workers runtime: trusts edge-set `cf-connecting-ip`.
 * - Behind reverse proxies (TRUST_PROXY=true): verifies optional `TRUSTED_PROXY_IPS`
 *   for `directPeerIp` and extracts from the right of `x-forwarded-for` using `TRUST_PROXY_HOPS`
 *   so client-injected leftmost XFF entries cannot spoof identity.
 * - Otherwise ignores proxy headers and returns direct socket IP or fallback.
 */
export function getClientIp(
  request: Request | null | undefined,
  fallbackOrDirectPeer = '127.0.0.1',
  explicitDirectPeer?: string
): string {
  const directCandidate = cleanIpToken(explicitDirectPeer ?? (fallbackOrDirectPeer !== '127.0.0.1' ? fallbackOrDirectPeer : undefined));
  const fallback = cleanIpToken(fallbackOrDirectPeer) ?? '127.0.0.1';

  if (!request) return directCandidate ?? fallback;

  if (isWorkersRuntime()) {
    const cfIp = cleanIpToken(request.headers.get('cf-connecting-ip'));
    if (cfIp) return cfIp;
  }

  const trustProxy = getEnvVar('TRUST_PROXY') === 'true';
  if (!trustProxy) {
    return directCandidate ?? fallback;
  }

  if (!isPeerInTrustedProxyList(directCandidate)) {
    return directCandidate ?? fallback;
  }

  if (getEnvVar('TRUST_CLOUDFLARE_HEADERS') === 'true') {
    const hasCfRay = Boolean(request.headers.get('cf-ray')?.trim());
    const cfIp = cleanIpToken(request.headers.get('cf-connecting-ip'));
    if (cfIp && hasCfRay) return cfIp;
  }

  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const chain = xff
      .split(',')
      .map((token) => cleanIpToken(token))
      .filter((ip): ip is string => Boolean(ip));

    if (chain.length > 0) {
      const hops = getTrustedProxyHops();
      const targetIndex = Math.max(0, chain.length - hops);
      return chain[targetIndex];
    }
  }

  const realIp = cleanIpToken(request.headers.get('x-real-ip'));
  if (realIp) return realIp;

  return directCandidate ?? fallback;
}
