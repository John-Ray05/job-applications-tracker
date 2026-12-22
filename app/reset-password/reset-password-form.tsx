"use client";

import { useActionState } from "react";
import { Alert, Button, hintClass, inputClass, labelClass } from "@/app/components/ui";
import { resetPassword, type ResetPasswordState } from "@/lib/account-email-actions";

export function ResetPasswordForm({ token, email }: { token: string; email: string }) {
  const [state, formAction, isPending] = useActionState<ResetPasswordState, FormData>(resetPassword, null);

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers save the new password against the right account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />

      <div>
        <label htmlFor="password" className={labelClass}>
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          required
          autoFocus
          aria-describedby="password-hint"
          className={inputClass()}
        />
        <p id="password-hint" className={hintClass}>
          8 to 72 characters. A longer passphrase is stronger than a short complex password.
        </p>
      </div>
      <div>
        <label htmlFor="confirmPassword" className={labelClass}>
          Confirm new password
        </label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required className={inputClass()} />
      </div>
      <Button type="submit" variant="primary" disabled={isPending} className="w-full">
        {isPending ? "Saving..." : "Save new password"}
      </Button>
    </form>
  );
}
