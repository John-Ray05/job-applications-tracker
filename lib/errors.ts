import { randomBytes } from "node:crypto";

/**
 * Logs an unexpected server error with context and returns a short reference ID
 * that is safe to show to users. Never put user content (resume text, passwords,
 * tokens) in `context`.
 */
export function reportError(error: unknown, context: Record<string, unknown> = {}): string {
  const ref = randomBytes(4).toString("hex").toUpperCase();
  const err = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { value: String(error) };
  console.error(JSON.stringify({ level: "error", ref, ...context, error: err, at: new Date().toISOString() }));
  return ref;
}

/** User-facing message for an unexpected failure. Contains no internal details. */
export function genericErrorMessage(ref: string): string {
  return `Something went wrong. Please try again. (Reference: ${ref})`;
}
