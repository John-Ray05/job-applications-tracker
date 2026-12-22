import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { generateRawToken, hashToken, isWellFormedToken } = await import("@/lib/auth-tokens");
const { appBaseUrl } = await import("@/lib/app-url");
const { emailTransportKind } = await import("@/lib/email");
const { escapeHtml, passwordResetMessage, verifyEmailMessage } = await import("@/lib/email-templates");
const { validateEnv } = await import("@/lib/env");
const { aiInputsMayBeUsedByProvider } = await import("@/lib/ai-disclosure");

describe("email link tokens", () => {
  it("are 256-bit, URL-safe, and unique", () => {
    const tokens = new Set(Array.from({ length: 50 }, generateRawToken));
    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(isWellFormedToken(token)).toBe(true);
  });

  it("are stored only as a SHA-256 hash", () => {
    const token = generateRawToken();
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
  });

  it.each([undefined, null, 42, "", "short", "x".repeat(43) + "y", "a".repeat(42) + "!"])("rejects malformed token %s", (value) => {
    expect(isWellFormedToken(value)).toBe(false);
  });
});

describe("appBaseUrl (no Host-header trust)", () => {
  it("uses AUTH_URL's origin", () => {
    expect(appBaseUrl({ AUTH_URL: "https://jobs.example.com/api/auth", NODE_ENV: "production" })).toBe("https://jobs.example.com");
  });
  it("uses the Vercel production URL, then the deployment URL", () => {
    expect(appBaseUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "tracker.vercel.app", VERCEL_URL: "tracker-abc.vercel.app" })).toBe(
      "https://tracker.vercel.app"
    );
    expect(appBaseUrl({ VERCEL_ENV: "preview", VERCEL_URL: "tracker-abc.vercel.app" })).toBe("https://tracker-abc.vercel.app");
  });
  it("falls back to localhost only outside production", () => {
    expect(appBaseUrl({ NODE_ENV: "development", PORT: "3100" })).toBe("http://localhost:3100");
    expect(() => appBaseUrl({ NODE_ENV: "production" })).toThrow(/AUTH_URL/);
  });
});

describe("emailTransportKind", () => {
  it("sends over SMTP when configured", () => {
    expect(emailTransportKind({ SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x", NODE_ENV: "production" })).toBe("smtp");
  });
  it("prints to the log in development, and refuses in production", () => {
    expect(emailTransportKind({ NODE_ENV: "development" })).toBe("console");
    expect(emailTransportKind({ NODE_ENV: "production" })).toBe("disabled");
    expect(emailTransportKind({ NODE_ENV: "production", EMAIL_TRANSPORT: "console" })).toBe("console");
  });
});

describe("email templates", () => {
  it("escapes user-supplied names in the HTML", () => {
    const message = verifyEmailMessage("a@example.com", '<img src=x onerror="alert(1)">', "https://app.test/verify-email?token=abc");
    expect(message.html).not.toContain("<img");
    expect(escapeHtml('<a href="x">&')).toBe("&lt;a href=&quot;x&quot;&gt;&amp;");
  });
  it("includes the link in both the text and HTML versions", () => {
    const url = "https://app.test/reset-password?token=abc&x=1";
    const message = passwordResetMessage("a@example.com", "Jane Doe", url);
    expect(message.text).toContain(url);
    expect(message.html).toContain("https://app.test/reset-password?token=abc&amp;x=1");
    expect(message.text.startsWith("Hi Jane,")).toBe(true);
  });
});

describe("validateEnv: email settings", () => {
  const base = { DATABASE_URL: "postgresql://u:p@host/db", AUTH_SECRET: "x".repeat(32) };

  it("requires email in production", () => {
    const result = validateEnv({ ...base, NODE_ENV: "production" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.join("\n")).toMatch(/SMTP_USER/);
  });
  it("accepts SMTP, or the console transport for tests", () => {
    expect(validateEnv({ ...base, NODE_ENV: "production", SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x" }).ok).toBe(true);
    expect(validateEnv({ ...base, NODE_ENV: "production", EMAIL_TRANSPORT: "console" }).ok).toBe(true);
  });
  it("rejects half an SMTP login", () => {
    expect(validateEnv({ ...base, NODE_ENV: "development", SMTP_USER: "a@gmail.com" }).ok).toBe(false);
  });
});

describe("AI provider disclosure", () => {
  it("is shown until GEMINI_PAID_TIER=true", () => {
    expect(aiInputsMayBeUsedByProvider({})).toBe(true);
    expect(aiInputsMayBeUsedByProvider({ GEMINI_PAID_TIER: "true" })).toBe(false);
  });
});
