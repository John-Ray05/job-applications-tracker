import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

export type RateLimitRule = { limit: number; windowSeconds: number };

function envInt(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Limits from docs/IMPROVEMENT_REQUIREMENTS.md (SEC-02). Override with env vars. */
export const RATE_LIMITS = {
  loginPerIp: { limit: envInt("RATE_LIMIT_LOGIN_PER_IP", 20), windowSeconds: 15 * 60 },
  loginFailuresPerAccount: { limit: envInt("RATE_LIMIT_LOGIN_FAILURES", 5), windowSeconds: 15 * 60 },
  registerPerIp: { limit: envInt("RATE_LIMIT_REGISTER_PER_IP", 5), windowSeconds: 60 * 60 },
  resumeImportPerUser: { limit: envInt("RATE_LIMIT_RESUME_PER_USER", 10), windowSeconds: 60 * 60 },
  aiDraftPerUser: { limit: envInt("RATE_LIMIT_AI_PER_USER", 20), windowSeconds: 24 * 60 * 60 },
  aiDraftGlobal: { limit: envInt("RATE_LIMIT_AI_GLOBAL", 500), windowSeconds: 24 * 60 * 60 },
  passwordResetPerIp: { limit: envInt("RATE_LIMIT_RESET_PER_IP", 10), windowSeconds: 60 * 60 },
  // Per-address limits stop the app from being used to flood someone's inbox.
  passwordResetPerEmail: { limit: 3, windowSeconds: 60 * 60 },
  signupExistingEmailPerEmail: { limit: 3, windowSeconds: 24 * 60 * 60 },
  verificationResendPerUser: { limit: 3, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; retryAfterSeconds: number };

let warnedUnavailable = false;
function failOpen(error: unknown): RateLimitResult {
  // Until the RateLimit table exists (migration not applied) or if the DB hiccups,
  // let the request through rather than locking every user out, and say so in the logs.
  if (!warnedUnavailable) {
    warnedUnavailable = true;
    console.warn(JSON.stringify({ level: "warn", msg: "Rate limiting unavailable; failing open", error: error instanceof Error ? error.message : String(error) }));
  }
  return { ok: true, remaining: Number.POSITIVE_INFINITY };
}

type Row = { count: number; windowStart: Date };

function toResult(row: Row | undefined, rule: RateLimitRule): RateLimitResult {
  if (!row) return { ok: true, remaining: rule.limit };
  if (row.count <= rule.limit) return { ok: true, remaining: rule.limit - row.count };
  const resetAt = row.windowStart.getTime() + rule.windowSeconds * 1000;
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) };
}

/** Counts one hit against `key` and reports whether the caller is still within the limit. */
export async function consumeRateLimit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      INSERT INTO "RateLimit" ("key", "count", "windowStart")
      VALUES (${key}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${rule.windowSeconds})
                       THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${rule.windowSeconds})
                       THEN now() ELSE "RateLimit"."windowStart" END
      RETURNING "count", "windowStart"`;
    return toResult(rows[0], rule);
  } catch (error) {
    return failOpen(error);
  }
}

/** Reports whether `key` is over its limit without counting a hit (used for login-failure lockouts). */
export async function checkRateLimit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  try {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT "count", "windowStart" FROM "RateLimit"
      WHERE "key" = ${key} AND "windowStart" >= now() - make_interval(secs => ${rule.windowSeconds})`;
    const row = rows[0];
    // At the limit already means the next attempt would exceed it.
    if (row && row.count >= rule.limit) return toResult({ ...row, count: rule.limit + 1 }, rule);
    return toResult(row, rule);
  } catch (error) {
    return failOpen(error);
  }
}

export async function clearRateLimit(key: string): Promise<void> {
  try {
    await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "key" = ${key}`;
  } catch (error) {
    failOpen(error);
  }
}

/** Best-effort client IP. Behind Vercel or another trusted proxy, x-forwarded-for is set by the platform. */
export function clientIpFrom(headerBag: Pick<Headers, "get">): string {
  const forwarded = headerBag.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headerBag.get("x-real-ip")?.trim() || "unknown";
}

export async function currentClientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

export function formatRetryAfter(seconds: number): string {
  if (seconds < 90) return "a minute";
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `${minutes} minutes`;
  return `${Math.ceil(minutes / 60)} hours`;
}
