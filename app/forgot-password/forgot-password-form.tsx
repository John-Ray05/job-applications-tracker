"use client";

import { useActionState } from "react";
import Link from "next/link";
import { authLinkClass } from "@/app/components/auth-card";
import { Alert, Button, inputClass, labelClass } from "@/app/components/ui";
import { requestPasswordReset, type ForgotPasswordState } from "@/lib/account-email-actions";

export function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState<ForgotPasswordState, FormData>(requestPasswordReset, null);

  if (state?.sent) {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          If an account exists for <strong className="font-semibold">{state.values?.email}</strong>, we&apos;ve sent it a link to reset the password.
          The link works for 30 minutes.
        </Alert>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Nothing arrived after a few minutes? Check your spam folder, and make sure you used the address you signed up with.
        </p>
        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          <Link href="/login" className={authLinkClass}>
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          defaultValue={state?.values?.email ?? ""}
          placeholder="you@example.com"
          className={inputClass()}
        />
      </div>
      <Button type="submit" variant="primary" disabled={isPending} className="w-full">
        {isPending ? "Sending..." : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Remembered it?{" "}
        <Link href="/login" className={authLinkClass}>
          Sign in
        </Link>
      </p>
    </form>
  );
}
