import { describe, expect, it } from "vitest";
import { isHttpUrl, optionalHttpUrl } from "@/lib/validation";
import { sanitizeCallbackUrl } from "@/lib/safe-redirect";

describe("isHttpUrl (SEC-01)", () => {
  it.each(["https://example.com/jobs/1", "http://localhost:3000/x", "HTTPS://EXAMPLE.COM"])("accepts %s", (url) => {
    expect(isHttpUrl(url)).toBe(true);
  });

  it.each(["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<b>x</b>", "file:///etc/passwd", "vbscript:msgbox", "ftp://x.com", "not a url", ""])(
    "rejects %s",
    (url) => {
      expect(isHttpUrl(url)).toBe(false);
    }
  );
});

describe("optionalHttpUrl", () => {
  it("allows an empty value", () => {
    expect(optionalHttpUrl.safeParse("").success).toBe(true);
  });
  it("trims before validating", () => {
    expect(optionalHttpUrl.parse("  https://example.com  ")).toBe("https://example.com");
  });
  it("rejects overly long links", () => {
    expect(optionalHttpUrl.safeParse(`https://example.com/${"a".repeat(2100)}`).success).toBe(false);
  });
});

describe("sanitizeCallbackUrl (open redirect protection)", () => {
  it("keeps same-site paths", () => {
    expect(sanitizeCallbackUrl("/applications/abc?x=1")).toBe("/applications/abc?x=1");
  });
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/\t/evil.com", undefined, 42])("falls back for %s", (raw) => {
    expect(sanitizeCallbackUrl(raw)).toBe("/dashboard");
  });
});
