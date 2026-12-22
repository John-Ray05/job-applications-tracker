"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { useToast } from "@/app/components/toast";
import { grantAiConsent } from "@/lib/account-actions";
import { draftCoverLetter, saveCoverLetterDraft, type CoverLetterActionState } from "@/lib/career-actions";
import { COVER_LETTER_MAX, JOB_DESCRIPTION_MAX, JOB_DESCRIPTION_MIN } from "@/lib/limits";

export type AiConsentStatus = "granted" | "none" | "unavailable";

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

export function CoverLetterPanel({
  application,
  initialConsent,
  hasResume,
  emailVerified,
  providerNotice,
}: {
  application: { id: string; jobDescription: string | null; coverLetter: string | null };
  initialConsent: AiConsentStatus;
  hasResume: boolean;
  emailVerified: boolean;
  /** Extra disclosure shown with the consent prompt (e.g. free-tier data use). */
  providerNotice?: string;
}) {
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [consent, setConsent] = useState(initialConsent);
  const [grantingConsent, startConsent] = useTransition();
  const [jobDescription, setJobDescription] = useState(application.jobDescription ?? "");
  const [letter, setLetter] = useState(application.coverLetter ?? "");
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const dirty = useRef(false);
  const letterEditedByUser = useRef(false);
  const overwriteConfirmed = useRef(false);

  // A new AI draft replaces the letter (the server already saved it).
  const [draftState, draftAction, drafting] = useActionState<CoverLetterActionState, FormData>(async (previous, formData) => {
    const result = await draftCoverLetter(previous, formData);
    if (result?.needsConsent) setConsent("none");
    if (result?.letter) {
      setLetter(result.letter);
      letterEditedByUser.current = false;
      dirty.current = false;
      if (result.error) {
        setSaveState({ kind: "error", message: result.error });
      } else {
        setSaveState({ kind: "saved" });
        showToast("Cover letter drafted.", "success");
      }
    }
    return result;
  }, null);

  // Debounced autosave of manual edits. Reports the real outcome, including validation failures.
  useEffect(() => {
    if (!dirty.current) return;
    setSaveState({ kind: "saving" });
    const timeout = setTimeout(() => {
      const data = new FormData();
      data.set("applicationId", application.id);
      data.set("jobDescription", jobDescription);
      data.set("coverLetter", letter);
      saveCoverLetterDraft(data)
        .then((result) => setSaveState(result.ok ? { kind: "saved" } : { kind: "error", message: result.error }))
        .catch(() => setSaveState({ kind: "error", message: "Couldn't reach the server. Your changes aren't saved yet." }));
    }, 700);
    return () => clearTimeout(timeout);
  }, [application.id, jobDescription, letter]);

  // Warn before leaving while edits are unsaved.
  useEffect(() => {
    if (saveState.kind !== "saving" && saveState.kind !== "error") return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState.kind]);

  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(letter);
      showToast("Cover letter copied to clipboard.", "success");
    } catch {
      showToast("Couldn't copy automatically. Select the text and copy it manually.", "error");
    }
  }

  function allowAi() {
    startConsent(async () => {
      const result = await grantAiConsent();
      if (result.ok) setConsent("granted");
      else showToast(result.error, "error");
    });
  }

  const jdLength = jobDescription.trim().length;

  return (
    <div>
      {!emailVerified ? (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Confirm your email address to use AI drafting. Use the link we emailed you, or resend it from the banner at the top of the page.
        </p>
      ) : consent === "unavailable" ? (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
          AI drafting is temporarily unavailable. Please try again later.
        </p>
      ) : consent === "none" ? (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100">
          <p className="font-medium">Allow AI drafting?</p>
          <p className="mt-1">
            To draft a cover letter, your resume text and the job description you paste are sent to Google&apos;s Gemini API.
            You can turn this off at any time in Settings.
          </p>
          {providerNotice && <p className="mt-2 font-medium">{providerNotice}</p>}
          <button
            type="button"
            onClick={allowAi}
            disabled={grantingConsent}
            className="mt-3 rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white hover:bg-violet-600 disabled:opacity-60"
          >
            {grantingConsent ? "Saving..." : "Allow and continue"}
          </button>
        </div>
      ) : (
        <form
          ref={formRef}
          action={draftAction}
          onSubmit={(event) => {
            if (letter && letterEditedByUser.current && !overwriteConfirmed.current) {
              event.preventDefault();
              setConfirmOverwrite(true);
            }
            overwriteConfirmed.current = false;
          }}
          className="space-y-3"
        >
          {!hasResume && (
            <p className="text-sm text-amber-800 dark:text-amber-300">Import your resume in Settings before drafting a letter.</p>
          )}
          <input type="hidden" name="applicationId" value={application.id} />
          <div className="flex items-baseline justify-between gap-2">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400" htmlFor={`job-description-${application.id}`}>
              Job description
            </label>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {jdLength < JOB_DESCRIPTION_MIN
                ? `${jdLength} / ${JOB_DESCRIPTION_MIN} characters minimum`
                : `${jobDescription.length.toLocaleString("en-US")} / ${JOB_DESCRIPTION_MAX.toLocaleString("en-US")}`}
            </span>
          </div>
          <textarea
            id={`job-description-${application.id}`}
            name="jobDescription"
            value={jobDescription}
            onChange={(event) => {
              dirty.current = true;
              setJobDescription(event.target.value);
            }}
            required
            minLength={JOB_DESCRIPTION_MIN}
            maxLength={JOB_DESCRIPTION_MAX}
            rows={5}
            placeholder={`Paste the job description here (at least ${JOB_DESCRIPTION_MIN} characters)...`}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-violet-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          {draftState?.error && !draftState.letter && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {draftState.error}
            </p>
          )}
          <button
            disabled={drafting || jdLength < JOB_DESCRIPTION_MIN || !hasResume}
            className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white hover:bg-violet-600 disabled:opacity-60"
          >
            {drafting ? <DraftingLabel /> : letter ? "Redraft cover letter" : "Draft cover letter"}
          </button>
        </form>
      )}

      {letter && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`letter-${application.id}`} className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Draft · edit before sending
            </label>
            <button type="button" onClick={copyLetter} className="text-xs font-medium text-zinc-700 underline underline-offset-4 dark:text-zinc-300">
              Copy draft
            </button>
          </div>
          <textarea
            id={`letter-${application.id}`}
            value={letter}
            maxLength={COVER_LETTER_MAX}
            onChange={(event) => {
              dirty.current = true;
              letterEditedByUser.current = true;
              setLetter(event.target.value);
            }}
            rows={12}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm leading-6 text-zinc-900 outline-none focus:border-violet-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <p className="text-right text-xs text-zinc-500 dark:text-zinc-400">
            {letter.length.toLocaleString("en-US")} / {COVER_LETTER_MAX.toLocaleString("en-US")}
          </p>
        </div>
      )}

      <p
        role="status"
        className={`mt-2 min-h-4 text-xs ${saveState.kind === "error" ? "text-red-700 dark:text-red-300" : "text-zinc-500 dark:text-zinc-400"}`}
      >
        {saveState.kind === "saving" && "Saving..."}
        {saveState.kind === "saved" && "All changes saved"}
        {saveState.kind === "error" && `Not saved: ${saveState.message}`}
      </p>
      {consent === "granted" && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Your resume and job description are sent to Google Gemini to generate this draft. Review it for accuracy.
        </p>
      )}

      <ConfirmDialog
        open={confirmOverwrite}
        title="Replace your edited letter?"
        confirmLabel="Replace with new draft"
        onConfirm={() => {
          setConfirmOverwrite(false);
          overwriteConfirmed.current = true;
          formRef.current?.requestSubmit();
        }}
        onCancel={() => setConfirmOverwrite(false)}
      >
        <p>You&apos;ve edited this letter. A new AI draft will replace your edits. Copy them first if you want to keep them.</p>
      </ConfirmDialog>
    </div>
  );
}

/** FE-07: shows elapsed time so a slow AI response doesn't look frozen. */
function DraftingLabel() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const interval = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(interval);
  }, []);
  return (
    <span aria-live="off">
      Drafting… {seconds}s <span className="opacity-75">(usually under 15s)</span>
    </span>
  );
}
