import { createHash } from "node:crypto";
import { z } from "zod";

const BCRYPT_MAX_BYTES = 72;

export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  // bcrypt ignores everything after 72 bytes, so longer passwords would be silently truncated.
  .refine((value) => new TextEncoder().encode(value).length <= BCRYPT_MAX_BYTES, "Password must be 72 bytes or fewer (about 72 characters).");

/**
 * SEC-04: checks the Have I Been Pwned password list using k-anonymity. Only the first
 * 5 hex characters of the SHA-1 hash leave the server; the password itself never does.
 * Fails open (returns false) if the service is slow or unreachable, so sign-up never breaks.
 */
export async function isBreachedPassword(password: string): Promise<boolean> {
  if (process.env.HIBP_CHECK === "off") return false;
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "job-application-tracker" },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const body = await response.text();
    return body.split("\n").some((line) => {
      const [candidate, count] = line.trim().split(":");
      return candidate === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

export const BREACHED_PASSWORD_MESSAGE =
  "This password has appeared in a known data breach. Please choose a different one.";
