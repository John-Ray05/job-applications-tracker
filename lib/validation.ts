import { z } from "zod";

const ALLOWED_URL_PROTOCOLS = new Set(["http:", "https:"]);

export const HTTP_URL_ERROR = "Enter a link that starts with http:// or https://.";

/** True only for absolute http(s) URLs. Rejects javascript:, data:, file:, vbscript:, etc. */
export function isHttpUrl(value: string): boolean {
  try {
    return ALLOWED_URL_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Optional http(s) URL field: empty string is allowed and means "no link". */
export const optionalHttpUrl = z
  .string()
  .trim()
  .max(2048, "That link is too long.")
  .refine((value) => value === "" || isHttpUrl(value), HTTP_URL_ERROR);
