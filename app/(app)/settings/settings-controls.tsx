"use client";

import { useActionState, useState, useTransition } from "react";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { useToast } from "@/app/components/toast";
import {
  changePassword,
  deleteAccount,
  deleteResume,
  grantAiConsent,
  revokeAiConsent,
  signOutEverywhere,
  type AccountResult,
  type ChangePasswordState,
  type DeleteAccountState,
} from "@/lib/account-actions";

const secondaryButton =
  "rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";
const dangerButton = "rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60";

function useResultAction() {
  const showToast = useToast();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<AccountResult>, successMessage: string, after?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        showToast(successMessage, "success");
        after?.();
      } else {
        showToast(result.error, "error");
      }
    });
  return [pending, run] as const;
}

export function ResumeControls({ fileName }: { fileName: string | null }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, run] = useResultAction();

  if (!fileName) {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">No resume stored yet.</p>;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Stored: <span className="font-medium">{fileName}</span>
      </p>
      <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>
        Delete resume
      </button>
      <ConfirmDialog
        open={confirming}
        title="Delete your stored resume?"
        confirmLabel="Delete resume"
        pendingLabel="Deleting..."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => run(deleteResume, "Resume deleted.", () => setConfirming(false))}
      >
        <p>The extracted resume text is removed from your account. Existing cover letter drafts are kept.</p>
      </ConfirmDialog>
    </div>
  );
}

export function AiConsentControls({ status, grantedAt }: { status: "granted" | "none" | "unavailable"; grantedAt: string | null }) {
  const [pending, run] = useResultAction();

  if (status === "unavailable") {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">AI settings are temporarily unavailable.</p>;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        {status === "granted"
          ? `Allowed since ${grantedAt}. Your resume and pasted job descriptions are sent to Google Gemini when you draft a letter.`
          : "Off. Nothing is sent to an AI provider."}
      </p>
      {status === "granted" ? (
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => run(revokeAiConsent, "AI drafting turned off.")}>
          Turn off
        </button>
      ) : (
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => run(grantAiConsent, "AI drafting allowed.")}>
          Allow AI drafting
        </button>
      )}
    </div>
  );
}

export function SignOutEverywhereControl() {
  const [confirming, setConfirming] = useState(false);
  const [pending, run] = useResultAction();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Signs out every browser and device, including this one. Other devices are signed out within 5 minutes.
      </p>
      <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>
        Sign out everywhere
      </button>
      <ConfirmDialog
        open={confirming}
        title="Sign out of all devices?"
        confirmLabel="Sign out everywhere"
        pendingLabel="Signing out..."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => run(signOutEverywhere, "Signed out everywhere.", () => setConfirming(false))}
      >
        <p>You&apos;ll need to sign in again on every device.</p>
      </ConfirmDialog>
    </div>
  );
}

export function DeleteAccountForm({ email, usesPassword }: { email: string; usesPassword: boolean }) {
  const [state, action, pending] = useActionState<DeleteAccountState, FormData>(deleteAccount, null);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Permanently deletes your account, every application, your resume, and all cover letters. This can&apos;t be undone.
        </p>
        <button type="button" className={dangerButton} onClick={() => setOpen(true)}>
          Delete account
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        {usesPassword ? (
          "Enter your password to confirm. Your account and all its data will be deleted immediately."
        ) : (
          <>
            Type <span className="font-medium">{email}</span> to confirm. Your account and all its data will be deleted immediately.
          </>
        )}
      </p>
      <label htmlFor="delete-confirmation" className="sr-only">
        {usesPassword ? "Password" : "Email address"}
      </label>
      <input
        id="delete-confirmation"
        name="confirmation"
        type={usesPassword ? "password" : "email"}
        autoComplete={usesPassword ? "current-password" : "off"}
        required
        aria-invalid={Boolean(state?.error)}
        aria-describedby={state?.error ? "delete-error" : undefined}
        className="w-full max-w-sm rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      />
      {state?.error && (
        <p id="delete-error" role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className={secondaryButton} onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
        <button type="submit" className={dangerButton} disabled={pending}>
          {pending ? "Deleting..." : "Permanently delete my account"}
        </button>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, null);
  const fields = [
    { name: "currentPassword", key: "current", label: "Current password", autoComplete: "current-password" },
    { name: "newPassword", key: "next", label: "New password", autoComplete: "new-password", hint: "8 to 72 characters. Checked against known breached passwords." },
    { name: "confirmPassword", key: "confirm", label: "Confirm new password", autoComplete: "new-password" },
  ] as const;
  return (
    <form action={action} className="max-w-sm space-y-3">
      {state?.error && !state.field && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      {fields.map((field) => {
        const error = state?.field === field.key ? state.error : undefined;
        return (
          <div key={field.name}>
            <label htmlFor={field.name} className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {field.label}
            </label>
            <input
              id={field.name}
              name={field.name}
              type="password"
              autoComplete={field.autoComplete}
              required
              maxLength={field.key === "current" ? 256 : 72}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${field.name}-error` : "hint" in field ? `${field.name}-hint` : undefined}
              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 ${error ? "border-red-500" : "border-zinc-300 dark:border-zinc-700"}`}
            />
            {"hint" in field && !error && (
              <p id={`${field.name}-hint`} className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {field.hint}
              </p>
            )}
            {error && (
              <p id={`${field.name}-error`} role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">
                {error}
              </p>
            )}
          </div>
        );
      })}
      <p className="text-xs text-zinc-500 dark:text-zinc-400">You&apos;ll be signed out on all devices and asked to sign in with the new password.</p>
      <button type="submit" disabled={pending} className={secondaryButton}>
        {pending ? "Changing..." : "Change password"}
      </button>
    </form>
  );
}
