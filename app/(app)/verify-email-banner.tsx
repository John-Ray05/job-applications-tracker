"use client";

import { useState, useTransition } from "react";
import { resendVerificationEmail } from "@/lib/account-email-actions";

export function VerifyEmailBanner({ email }: { email: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function resend() {
    startTransition(async () => {
      const response = await resendVerificationEmail();
      setResult(response.ok ? { ok: true, text: response.message } : { ok: false, text: response.error });
    });
  }

  return (
    <div className="border-b border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-sm text-amber-900 sm:px-6 dark:text-amber-200">
        <p>
          <span className="font-medium">Confirm your email address.</span> We sent a link to {email}. AI cover letters unlock once it&apos;s confirmed.
        </p>
        <div className="flex items-center gap-3">
          {result && (
            <span role={result.ok ? "status" : "alert"} className={result.ok ? "" : "text-red-700 dark:text-red-300"}>
              {result.text}
            </span>
          )}
          {!result?.ok && (
            <button
              type="button"
              onClick={resend}
              disabled={pending}
              className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100 dark:hover:bg-amber-900"
            >
              {pending ? "Sending..." : "Resend email"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
