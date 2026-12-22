import { z } from "zod";

/**
 * SEC-11 / NFR-05: required configuration, checked once at server start (see instrumentation.ts).
 * Set SKIP_ENV_VALIDATION=1 for builds that run without real secrets (e.g. CI).
 */
const optionalSecret = z.string().optional().transform((value) => value || undefined);

const envSchema = z
  .object({
    DATABASE_URL: z.string().url("DATABASE_URL must be a postgres connection URL."),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters. Generate one with `npx auth secret`."),
    AUTH_URL: z.string().url().optional(),
    AUTH_GOOGLE_ID: optionalSecret,
    AUTH_GOOGLE_SECRET: optionalSecret,
    AUTH_GITHUB_ID: optionalSecret,
    AUTH_GITHUB_SECRET: optionalSecret,
    GEMINI_API_KEY: optionalSecret,
    SMTP_USER: optionalSecret,
    SMTP_PASSWORD: optionalSecret,
    SMTP_HOST: optionalSecret,
    SMTP_PORT: z.string().regex(/^\d+$/, "SMTP_PORT must be a number.").optional(),
    EMAIL_FROM: optionalSecret,
    EMAIL_TRANSPORT: z.enum(["smtp", "console"]).optional(),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      ctx.addIssue({ code: "custom", path: ["SMTP_PASSWORD"], message: "Set both SMTP_USER and SMTP_PASSWORD, or neither." });
    }
    if (env.NODE_ENV === "production" && !env.SMTP_USER && env.EMAIL_TRANSPORT !== "console") {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_USER"],
        message: "Email is required in production (password reset and verification). Set SMTP_USER and SMTP_PASSWORD.",
      });
    }
    for (const provider of ["GOOGLE", "GITHUB"] as const) {
      const id = env[`AUTH_${provider}_ID`];
      const secret = env[`AUTH_${provider}_SECRET`];
      if (Boolean(id) !== Boolean(secret)) {
        ctx.addIssue({ code: "custom", path: [`AUTH_${provider}_SECRET`], message: `Set both AUTH_${provider}_ID and AUTH_${provider}_SECRET, or neither.` });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(source: Record<string, string | undefined> = process.env): { ok: true; env: Env } | { ok: false; problems: string[] } {
  const parsed = envSchema.safeParse(source);
  if (parsed.success) return { ok: true, env: parsed.data };
  return { ok: false, problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
}

/** Production-only warnings that shouldn't stop the server. */
export function envWarnings(source: Record<string, string | undefined> = process.env): string[] {
  const warnings: string[] = [];
  if (source.NODE_ENV === "production" && !source.AUTH_URL && !source.VERCEL) {
    warnings.push("AUTH_URL is not set. Outside Vercel, set it to the app's public URL.");
  }
  if (!source.GEMINI_API_KEY) warnings.push("GEMINI_API_KEY is not set; AI cover letters are disabled.");
  return warnings;
}
