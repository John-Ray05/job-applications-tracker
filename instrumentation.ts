/** Runs once when the server starts. Fails fast on missing or invalid configuration. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.SKIP_ENV_VALIDATION) return;
  const { envWarnings, validateEnv } = await import("./lib/env");
  const result = validateEnv();
  if (!result.ok) {
    throw new Error(`Invalid environment configuration:\n  - ${result.problems.join("\n  - ")}\nSee .env.example.`);
  }
  for (const warning of envWarnings()) {
    console.warn(JSON.stringify({ level: "warn", msg: warning }));
  }
}
