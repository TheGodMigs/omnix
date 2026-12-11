const BASE = 'http://omnix.invalid';

/**
 * Returns a same-origin path for post-auth redirects, or the fallback.
 * Rejects absolute URLs, protocol-relative (//evil.com) and backslash tricks.
 */
export function safeNextPath(value: unknown, fallback = '/app'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
