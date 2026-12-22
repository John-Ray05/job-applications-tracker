/**
 * Returns `raw` only if it is a same-site path; otherwise the fallback. Blocks open
 * redirects such as "//evil.com", "/\\evil.com", and absolute URLs.
 */
export function sanitizeCallbackUrl(raw: unknown, fallback = "/dashboard"): string {
  if (typeof raw !== "string" || raw.length > 2048) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // Control characters (e.g. tab/newline) can be stripped by browsers into "//".
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
