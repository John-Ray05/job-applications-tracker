"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth, signOut } from "@/auth";
import { providerLabel, sendEmailAfterResponse } from "@/lib/account-emails";
import { appUrl } from "@/lib/app-url";
import { consumeToken, findValidToken, issueToken } from "@/lib/auth-tokens";
import { sendEmail } from "@/lib/email";
import { oauthOnlyResetMessage, passwordChangedMessage, passwordResetMessage, verifyEmailMessage } from "@/lib/email-templates";
import { genericErrorMessage, reportError } from "@/lib/errors";
import { BREACHED_PASSWORD_MESSAGE, isBreachedPassword, newPasswordSchema } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS, clearRateLimit, consumeRateLimit, currentClientIp, formatRetryAfter } from "@/lib/rate-limit";
import { bumpTokenVersion } from "@/lib/user-settings";

export type ForgotPasswordState = { sent?: boolean; error?: string; values?: { email?: string } } | null;
export type ResetPasswordState = { error?: string } | null;
export type ResendVerificationResult = { ok: true; message: string } | { ok: false; error: string };

const RESET_LINK_INVALID = "This link has expired or was already used. Request a new one below.";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Always answers the same way, whether or not the address has an account. The lookup and
 * the email happen after the response (see sendEmailAfterResponse).
 */
export async function requestPasswordReset(_previous: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const values = { email: text(formData, "email") };
  const parsed = z.string().trim().toLowerCase().email().max(254).safeParse(values.email);
  if (!parsed.success) return { error: "Please enter a valid email address.", values };
  const email = parsed.data;

  const ipLimit = await consumeRateLimit(`reset:ip:${await currentClientIp()}`, RATE_LIMITS.passwordResetPerIp);
  if (!ipLimit.ok) {
    return { error: `Too many requests. Please try again in ${formatRetryAfter(ipLimit.retryAfterSeconds)}.`, values };
  }

  sendEmailAfterResponse("requestPasswordReset", async () => {
    const perEmail = await consumeRateLimit(`reset:email:${email}`, RATE_LIMITS.passwordResetPerEmail);
    if (!perEmail.ok) return null;

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, passwordHash: true, accounts: { select: { provider: true } } },
    });
    if (!user) return null;

    if (!user.passwordHash) {
      return oauthOnlyResetMessage(email, user.name, user.accounts.map((account) => providerLabel(account.provider)), appUrl("/login"));
    }
    const token = await issueToken(user.id, "PASSWORD_RESET");
    return passwordResetMessage(email, user.name, appUrl(`/reset-password?token=${token}`));
  });

  return { sent: true, values };
}

export async function resetPassword(_previous: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const token = formData.get("token");
  const password = text(formData, "password");

  // Check the new password before using the link, so a typo doesn't burn it.
  const parsed = newPasswordSchema.safeParse(password);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Choose a different password." };
  if (password !== text(formData, "confirmPassword")) return { error: "The passwords don't match." };
  if (!(await findValidToken(token, "PASSWORD_RESET"))) return { error: RESET_LINK_INVALID };
  if (await isBreachedPassword(password)) return { error: BREACHED_PASSWORD_MESSAGE };

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = await consumeToken(token, "PASSWORD_RESET");
  if (!userId) return { error: RESET_LINK_INVALID };

  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true, emailVerified: true } });
    await prisma.user.update({
      where: { id: userId },
      // Following the emailed link also proves the person controls the address.
      data: { passwordHash, ...(user.emailVerified ? {} : { emailVerified: new Date() }) },
    });
    await prisma.authToken.deleteMany({ where: { userId, type: "PASSWORD_RESET" } });
    await bumpTokenVersion(userId);
    await clearRateLimit(`login:fail:${user.email}`);
    console.info(JSON.stringify({ level: "info", msg: "Password reset", userId, at: new Date().toISOString() }));
    sendEmailAfterResponse("resetPassword.notice", async () => passwordChangedMessage(user.email, user.name, appUrl("/forgot-password")));
  } catch (error) {
    const ref = reportError(error, { action: "resetPassword", userId });
    return { error: genericErrorMessage(ref) };
  }

  // Also end the session in this browser now; other devices are rejected at their next check.
  await signOut({ redirectTo: "/login?notice=password-reset" });
  return null;
}

export async function resendVerificationEmail(): Promise<ResendVerificationResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." };

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true, emailVerified: true } });
  if (!user) return { ok: false, error: "Please sign in again." };
  if (user.emailVerified) return { ok: true, message: "Your email is already confirmed." };

  const limit = await consumeRateLimit(`verify:resend:${userId}`, RATE_LIMITS.verificationResendPerUser);
  if (!limit.ok) {
    return { ok: false, error: `You've asked for several emails already. Try again in ${formatRetryAfter(limit.retryAfterSeconds)}.` };
  }

  try {
    const token = await issueToken(userId, "EMAIL_VERIFICATION");
    await sendEmail(verifyEmailMessage(user.email, user.name, appUrl(`/verify-email?token=${token}`)));
  } catch (error) {
    const ref = reportError(error, { action: "resendVerificationEmail", userId });
    return { ok: false, error: `We couldn't send the email right now. Please try again later. (Reference: ${ref})` };
  }
  return { ok: true, message: `We sent a new link to ${user.email}. Check your inbox and spam folder.` };
}
