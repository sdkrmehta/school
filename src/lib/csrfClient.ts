/**
 * Client-side CSRF double-submit token manager & safe fetch wrapper.
 * Automatically reads `sb_csrf_token` cookie (or fetches `/api/auth/csrf`),
 * attaches `X-CSRF-Token` on mutating requests, and retries once if stale.
 */

let cachedCsrfToken = '';

export function readCsrfCookie(): string {
  if (typeof document === 'undefined') return '';
  const pairs = document.cookie.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'sb_csrf_token') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

export function setCachedCsrfToken(token: string | null | undefined): void {
  if (token && typeof token === 'string') {
    cachedCsrfToken = token;
  }
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const fromCookie = readCsrfCookie();
    if (fromCookie) {
      cachedCsrfToken = fromCookie;
      return fromCookie;
    }
    if (cachedCsrfToken) {
      return cachedCsrfToken;
    }
  }

  const res = await fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'same-origin',
  });
  if (res.ok) {
    const data = (await res.json().catch(() => null)) as { csrfToken?: string } | null;
    if (data?.csrfToken) {
      cachedCsrfToken = data.csrfToken;
      return data.csrfToken;
    }
  }
  return readCsrfCookie() || cachedCsrfToken;
}

export async function secureFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const headers = new Headers(init.headers || {});

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isMutation) {
    const csrfToken = await ensureCsrfToken(false);
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  let response = await fetch(input, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  if (isMutation && response.status === 403) {
    const cloned = response.clone();
    const body = (await cloned.json().catch(() => null)) as { code?: string } | null;
    if (body?.code === 'CSRF_INVALID') {
      const fresh = await ensureCsrfToken(true);
      if (fresh) {
        headers.set('X-CSRF-Token', fresh);
        response = await fetch(input, {
          ...init,
          credentials: 'same-origin',
          headers,
        });
      }
    }
  }

  return response;
}
