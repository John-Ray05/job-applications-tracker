import { describe, expect, it } from "vitest";
import { applicationSchema, collectFieldErrors, listQuerySchema, validateApplicationField } from "@/lib/schemas";

const valid = {
  company: "Acme",
  role: "Engineer",
  status: "APPLIED",
  location: "",
  salary: "",
  jobUrl: "",
  appliedAt: "",
  notes: "",
};

describe("applicationSchema", () => {
  it("accepts a minimal application", () => {
    expect(applicationSchema.safeParse(valid).success).toBe(true);
  });

  it("requires company and role, reporting both", () => {
    const result = applicationSchema.safeParse({ ...valid, company: "  ", role: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = collectFieldErrors(result.error);
      expect(errors.company).toMatch(/required/i);
      expect(errors.role).toMatch(/required/i);
    }
  });

  it("rejects unknown statuses", () => {
    expect(applicationSchema.safeParse({ ...valid, status: "HIRED" }).success).toBe(false);
  });

  it("rejects future applied dates and malformed dates", () => {
    expect(applicationSchema.safeParse({ ...valid, appliedAt: "2999-01-01" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, appliedAt: "13/01/2026" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, appliedAt: "2026-01-15" }).success).toBe(true);
  });

  it("rejects notes over the limit", () => {
    expect(applicationSchema.safeParse({ ...valid, notes: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("validateApplicationField (on-blur validation)", () => {
  it("returns a message for an invalid link and nothing for a valid one", () => {
    expect(validateApplicationField("jobUrl", "javascript:alert(1)")).toMatch(/http/);
    expect(validateApplicationField("jobUrl", "https://example.com")).toBeUndefined();
  });
});

describe("listQuerySchema", () => {
  it("falls back to safe defaults for bad input", () => {
    expect(listQuerySchema.parse({ q: "", status: "NOPE", view: "admin", sort: "drop table", page: "-3" })).toEqual({
      q: "",
      status: undefined,
      view: "active",
      sort: "updated",
      page: 1,
    });
  });

  it("parses valid filters", () => {
    expect(listQuerySchema.parse({ q: " acme ", status: "OFFER", view: "archived", sort: "company", page: "2" })).toEqual({
      q: "acme",
      status: "OFFER",
      view: "archived",
      sort: "company",
      page: 2,
    });
  });
});
