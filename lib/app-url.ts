/**
 * The public origin used in links we email to people (verification, password reset).
 *
 * Never derived from the incoming request's Host header: an attacker could otherwise
 * request a reset for someone else with a forged Host and receive a link to their own site.
 */
export function appBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.AUTH_URL || env.APP_URL;
  if (explicit) return new URL(explicit).origin;

  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;

  if (env.NODE_ENV !== "production") return `http://localhost:${env.PORT || 3000}`;

  throw new Error("Set AUTH_URL to the app's public URL so emails can link back to it.");
}

export function appUrl(path: string, env?: Record<string, string | undefined>): string {
  return new URL(path, appBaseUrl(env)).toString();
}
