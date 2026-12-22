"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { sendEmailAfterResponse } from "@/lib/account-emails";
import { appUrl } from "@/lib/app-url";
import { passwordChangedMessage } from "@/lib/email-templates";
import { genericErrorMessage, reportError } from "@/lib/errors";
import { BREACHED_PASSWORD_MESSAGE, isBreachedPassword, newPasswordSchema } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS, checkRateLimit, clearRateLimit, consumeRateLimit } from "@/lib/rate-limit";
import { SettingsUnavailableError, bumpTokenVersion, setAiConsent } from "@/lib/user-settings";

export type AccountResult = { ok: true } | { ok: false; error: string };
export type DeleteAccountState = { error?: string } | null;
export type ChangePasswordState = { error?: string; field?: "current" | "next" | "confirm" } | null;

const SETTINGS_UNAVAILABLE = "This setting isn't available yet. Please try again later.";

async function requireUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return session.user.id;
}

async function runSettingsChange(action: string, userId: string, change: () => Promise<void>): Promise<AccountResult> {
  try {
    await change();
  } catch (error) {
    if (error instanceof SettingsUnavailableError) {
      const ref = reportError(error, { action, userId });
      return { ok: false, error: `${SETTINGS_UNAVAILABLE} (Reference: ${ref})` };
    }
    const ref = reportError(error, { action, userId });
    return { ok: false, error: genericErrorMessage(ref) };
  }
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { ok: true };
}

export async function grantAiConsent(): Promise<AccountResult> {
  const userId = await requireUserId();
  return runSettingsChange("grantAiConsent", userId, () => setAiConsent(userId, true));
}

export async function revokeAiConsent(): Promise<AccountResult> {
  const userId = await requireUserId();
  return runSettingsChange("revokeAiConsent", userId, () => setAiConsent(userId, false));
}

export async function deleteResume(): Promise<AccountResult> {
  const userId = await requireUserId();
  return runSettingsChange("deleteResume", userId, async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { resumeText: null, resumeFileName: null },
      select: { id: true },
    });
  });
}

/** Revokes every session for this user, including this one. */
export async function signOutEverywhere(): Promise<AccountResult> {
  const userId = await requireUserId();
  const result = await runSettingsChange("signOutEverywhere", userId, () => bumpTokenVersion(userId));
  if (!result.ok) return result;
  await signOut({ redirectTo: "/login" });
  return result;
}

/**
 * Permanently deletes the account and all its data (applications, resume, OAuth links).
 * Password users must re-enter their password; OAuth-only users must type their email.
 */
export async function deleteAccount(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const userId = await requireUserId();
  const failureKey = `delete:fail:${userId}`;
  const limit = await checkRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
  if (!limit.ok) return { error: "Too many incorrect attempts. Please wait 15 minutes and try again." };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true },
  });
  if (!user) redirect("/login");

  const confirmation = formData.get("confirmation");
  const confirmed =
    typeof confirmation === "string" &&
    (user.passwordHash
      ? await bcrypt.compare(confirmation, user.passwordHash)
      : confirmation.trim().toLowerCase() === user.email.toLowerCase());

  if (!confirmed) {
    await consumeRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
    return { error: user.passwordHash ? "That password is incorrect." : "That email doesn't match your account." };
  }

  try {
    await prisma.user.delete({ where: { id: userId }, select: { id: true } });
  } catch (error) {
    const ref = reportError(error, { action: "deleteAccount", userId });
    return { error: genericErrorMessage(ref) };
  }
  await clearRateLimit(failureKey);
  console.info(JSON.stringify({ level: "info", event: "account_deleted", userId, at: new Date().toISOString() }));

  await signOut({ redirectTo: "/?deleted=1" });
  return null;
}

/**
 * FR-12: changes the password, then signs out every session (including this one)
 * so a stolen session can't outlive the password change.
 */
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const userId = await requireUserId();
  const current = formData.get("currentPassword");
  const next = formData.get("newPassword");
  const confirm = formData.get("confirmPassword");
  if (typeof current !== "string" || typeof next !== "string" || typeof confirm !== "string") {
    return { error: "Fill in all three fields." };
  }

  const failureKey = `password:fail:${userId}`;
  const limit = await checkRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
  if (!limit.ok) return { error: "Too many incorrect attempts. Please wait 15 minutes and try again.", field: "current" };

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true, email: true, name: true } });
  if (!user?.passwordHash) return { error: "Your account signs in with Google or GitHub, so it has no password to change." };
  if (!(await bcrypt.compare(current, user.passwordHash))) {
    await consumeRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
    return { error: "Your current password is incorrect.", field: "current" };
  }

  const parsed = newPasswordSchema.safeParse(next);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Choose a stronger password.", field: "next" };
  if (next !== confirm) return { error: "The new passwords don't match.", field: "confirm" };
  if (next === current) return { error: "Choose a password you haven't used here before.", field: "next" };
  if (await isBreachedPassword(next)) return { error: BREACHED_PASSWORD_MESSAGE, field: "next" };

  try {
    await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, 12) }, select: { id: true } });
    await bumpTokenVersion(userId);
  } catch (error) {
    const ref = reportError(error, { action: "changePassword", userId });
    return { error: genericErrorMessage(ref) };
  }
  await clearRateLimit(failureKey);
  console.info(JSON.stringify({ level: "info", event: "password_changed", userId, at: new Date().toISOString() }));
  sendEmailAfterResponse("changePassword.notice", async () => passwordChangedMessage(user.email, user.name, appUrl("/forgot-password")));
  await signOut({ redirectTo: "/login?notice=password-changed" });
  return null;
}
