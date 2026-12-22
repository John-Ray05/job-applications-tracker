import { prisma } from "@/lib/prisma";

/**
 * Access to the UserSettings table. Every read tolerates the table not existing yet
 * (migration 20261213000000_phase1_security not applied), so the app keeps working.
 */

let warned = false;
function warnUnavailable(error: unknown) {
  if (warned) return;
  warned = true;
  console.warn(JSON.stringify({ level: "warn", msg: "UserSettings table unavailable; run `npx prisma migrate deploy`", error: error instanceof Error ? error.message : String(error) }));
}

export class SettingsUnavailableError extends Error {
  constructor() {
    super("UserSettings table is unavailable");
  }
}

/** Returns the user's token version, or null when it can't be read (caller should not revoke on null). */
export async function getTokenVersion(userId: string): Promise<number | null> {
  try {
    const row = await prisma.userSettings.findUnique({ where: { userId }, select: { tokenVersion: true } });
    return row?.tokenVersion ?? 0;
  } catch (error) {
    warnUnavailable(error);
    return null;
  }
}

/** Invalidates every existing session for the user. Throws SettingsUnavailableError if it can't. */
export async function bumpTokenVersion(userId: string): Promise<void> {
  try {
    await prisma.userSettings.upsert({
      where: { userId },
      create: { userId, tokenVersion: 1 },
      update: { tokenVersion: { increment: 1 } },
    });
  } catch (error) {
    warnUnavailable(error);
    throw new SettingsUnavailableError();
  }
}

export type AiConsent = { status: "granted"; at: Date } | { status: "none" } | { status: "unavailable" };

export async function getAiConsent(userId: string): Promise<AiConsent> {
  try {
    const row = await prisma.userSettings.findUnique({ where: { userId }, select: { aiConsentAt: true } });
    return row?.aiConsentAt ? { status: "granted", at: row.aiConsentAt } : { status: "none" };
  } catch (error) {
    warnUnavailable(error);
    return { status: "unavailable" };
  }
}

export async function setAiConsent(userId: string, granted: boolean): Promise<void> {
  const aiConsentAt = granted ? new Date() : null;
  try {
    await prisma.userSettings.upsert({
      where: { userId },
      create: { userId, aiConsentAt },
      update: { aiConsentAt },
    });
  } catch (error) {
    warnUnavailable(error);
    throw new SettingsUnavailableError();
  }
}
