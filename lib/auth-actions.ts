"use server";

import bcrypt from "bcryptjs";
import { AuthError, CredentialsSignin } from "next-auth";
import { z } from "zod";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { sendEmailAfterResponse } from "@/lib/account-emails";
import { appUrl } from "@/lib/app-url";
import { issueToken } from "@/lib/auth-tokens";
import { accountExistsMessage, verifyEmailMessage } from "@/lib/email-templates";
import { genericErrorMessage, reportError } from "@/lib/errors";
import { BREACHED_PASSWORD_MESSAGE, isBreachedPassword, newPasswordSchema } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { sanitizeCallbackUrl } from "@/lib/safe-redirect";
import { RATE_LIMITS, consumeRateLimit, currentClientIp, formatRetryAfter } from "@/lib/rate-limit";

export type AuthActionState = {
  error?: string;
  /** Non-secret submitted values, returned on failure so the form keeps them. Never includes the password. */
  values?: { name?: string; email?: string };
} | null;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80, "Name must be 80 characters or fewer."),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: newPasswordSchema,
});

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function loginWithCredentials(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse({
    email: values.email,
    password: text(formData, "password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid credentials.", values };
  }

  const redirectTo = sanitizeCallbackUrl(formData.get("callbackUrl"));

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo,
    });
    return null;
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        if ((error as CredentialsSignin).code === "too_many_attempts") {
          return { error: "Too many sign-in attempts. Please wait 15 minutes and try again.", values };
        }
        return { error: "Invalid email or password.", values };
      }
      const ref = reportError(error, { action: "loginWithCredentials", type: error.type });
      return { error: genericErrorMessage(ref), values };
    }
    throw error;
  }
}

export async function registerUser(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const values = { name: text(formData, "name"), email: text(formData, "email") };

  const parsed = registerSchema.safeParse({ ...values, password: text(formData, "password") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input.", values };
  }

  const limit = await consumeRateLimit(`register:ip:${await currentClientIp()}`, RATE_LIMITS.registerPerIp);
  if (!limit.ok) {
    return { error: `Too many sign-up attempts. Please try again in ${formatRetryAfter(limit.retryAfterSeconds)}.`, values };
  }

  const { name, email, password } = parsed.data;
  if (await isBreachedPassword(password)) {
    return { error: BREACHED_PASSWORD_MESSAGE, values };
  }

  // SEC-05: the response is the same whether or not the email already has an account.
  // Hash in both cases so timing doesn't differ, and send either email after the response.
  const passwordHash = await bcrypt.hash(password, 12);
  let createdUserId: string | null = null;
  try {
    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!existingUser) {
      const user = await prisma.user.create({ data: { name, email, passwordHash }, select: { id: true } });
      createdUserId = user.id;
    }
  } catch (error) {
    // A simultaneous sign-up with the same email: treat it as an existing account.
    if ((error as { code?: string })?.code !== "P2002") {
      const ref = reportError(error, { action: "registerUser" });
      return { error: genericErrorMessage(ref), values };
    }
  }

  if (createdUserId) {
    const userId = createdUserId;
    sendEmailAfterResponse("registerUser.verify", async () => {
      const token = await issueToken(userId, "EMAIL_VERIFICATION");
      return verifyEmailMessage(email, name, appUrl(`/verify-email?token=${token}`));
    });
  } else {
    sendEmailAfterResponse("registerUser.exists", async () => {
      const limit = await consumeRateLimit(`signup:exists:${email}`, RATE_LIMITS.signupExistingEmailPerEmail);
      if (!limit.ok) return null;
      const user = await prisma.user.findUnique({ where: { email }, select: { name: true } });
      return accountExistsMessage(email, user?.name ?? null, appUrl("/login"), appUrl("/forgot-password"));
    });
  }

  redirect("/check-email");
}

export async function loginWithOAuth(formData: FormData): Promise<void> {
  const provider = formData.get("provider");
  if (provider !== "google" && provider !== "github") {
    return;
  }

  const redirectTo = sanitizeCallbackUrl(formData.get("callbackUrl"));
  await signIn(provider, { redirectTo });
}

export async function logoutUser(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
