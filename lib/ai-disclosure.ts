/**
 * Gemini's free tier lets Google use submitted content to improve its products, and human
 * reviewers may read it. Set GEMINI_PAID_TIER=true once billing is enabled on the API key.
 */
export function aiInputsMayBeUsedByProvider(env: Record<string, string | undefined> = process.env): boolean {
  return env.GEMINI_PAID_TIER !== "true";
}

export const FREE_TIER_NOTICE =
  "This app uses Gemini's free tier, so Google may use what's sent to improve its products, and human reviewers may read it. Only allow this if you're comfortable with that.";
