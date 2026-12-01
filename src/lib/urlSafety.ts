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
