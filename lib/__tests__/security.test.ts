import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isBreachedPassword, newPasswordSchema } from "@/lib/password";
import { detectResumeKind } from "@/lib/resume-parsing";
import { envWarnings, validateEnv } from "@/lib/env";

describe("newPasswordSchema (SEC-04)", () => {
  it("requires 8+ characters", () => {
    expect(newPasswordSchema.safeParse("short").success).toBe(false);
  });
  it("rejects passwords longer than bcrypt's 72-byte limit, counting bytes not characters", () => {
    expect(newPasswordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(73)).success).toBe(false);
    // 25 three-byte characters = 75 bytes
    expect(newPasswordSchema.safeParse("€".repeat(25)).success).toBe(false);
  });
});

describe("isBreachedPassword (k-anonymity)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends only the 5-character hash prefix and matches the suffix", async () => {
    const hash = createHash("sha1").update("password123").digest("hex").toUpperCase();
    const fetchMock = vi.fn().mockResolvedValue(new Response(`0000000000000000000000000000000000A:0\n${hash.slice(5)}:12345\n`));
    vi.stubGlobal("fetch", fetchMock);

    await expect(isBreachedPassword("password123")).resolves.toBe(true);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url.endsWith(`/range/${hash.slice(0, 5)}`)).toBe(true);
    expect(url).not.toContain("password123");
  });

  it("ignores padding entries with a zero count", async () => {
    const hash = createHash("sha1").update("unique-pass").digest("hex").toUpperCase();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(`${hash.slice(5)}:0\n`)));
    await expect(isBreachedPassword("unique-pass")).resolves.toBe(false);
  });

  it("fails open when the service is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(isBreachedPassword("anything")).resolves.toBe(false);
  });
});

describe("detectResumeKind (SEC-07)", () => {
  const bytes = (s: string) => new Uint8Array(Buffer.from(s, "binary"));

  it("trusts file contents, not the extension", () => {
    expect(detectResumeKind(bytes("%PDF-1.7 ..."), "resume.pdf")).toBe("pdf");
    expect(detectResumeKind(bytes("%PDF-1.7 ..."), "resume.txt")).toBe("pdf");
    expect(detectResumeKind(bytes("MZ\x90\x00 executable"), "resume.pdf")).toBeNull();
  });
  it("requires a ZIP header for .docx", () => {
    expect(detectResumeKind(bytes("PK\x03\x04...."), "cv.docx")).toBe("docx");
    expect(detectResumeKind(bytes("hello"), "cv.docx")).toBeNull();
  });
  it("rejects binary data posing as text", () => {
    expect(detectResumeKind(bytes("plain resume text"), "cv.md")).toBe("text");
    expect(detectResumeKind(bytes("abc\x00def"), "cv.txt")).toBeNull();
  });
});

describe("validateEnv (SEC-11)", () => {
  const base = { DATABASE_URL: "postgresql://u:p@host/db", AUTH_SECRET: "x".repeat(32), NODE_ENV: "production", SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "x" };

  it("accepts a complete configuration", () => {
    expect(validateEnv(base).ok).toBe(true);
  });
  it("reports a short AUTH_SECRET and a half-configured OAuth provider", () => {
    const result = validateEnv({ ...base, AUTH_SECRET: "short", AUTH_GOOGLE_ID: "id-only" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.join("\n")).toMatch(/AUTH_SECRET/);
      expect(result.problems.join("\n")).toMatch(/AUTH_GOOGLE/);
    }
  });
  it("warns when AUTH_URL is missing in production outside Vercel", () => {
    expect(envWarnings(base).join(" ")).toMatch(/AUTH_URL/);
    expect(envWarnings({ ...base, VERCEL: "1", GEMINI_API_KEY: "k" })).toEqual([]);
  });
});
