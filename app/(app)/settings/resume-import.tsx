"use client";

import { useActionState, useEffect, useRef } from "react";
import { useToast } from "@/app/components/toast";
import { buttonClass } from "@/app/components/ui";
import { importResume, type ResumeActionState } from "@/lib/career-actions";

export function ResumeImport({ hasResume }: { hasResume: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const showToast = useToast();
  const [state, action, pending] = useActionState<ResumeActionState, FormData>(importResume, null);

  useEffect(() => {
    if (state?.success) {
      ref.current?.reset();
      showToast(state.success, "success");
    }
  }, [state, showToast]);

  return (
    <form ref={ref} action={action} className="space-y-2">
      <label htmlFor="resume-file" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
        {hasResume ? "Replace with a new file" : "Import a resume"}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          id="resume-file"
          name="resume"
          type="file"
          required
          aria-describedby="resume-hint"
          accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-800 dark:text-zinc-400 dark:file:bg-zinc-800 dark:file:text-zinc-100"
        />
        <button disabled={pending} className={buttonClass("secondary", "md", "shrink-0")}>
          {pending ? "Importing..." : hasResume ? "Replace resume" : "Import resume"}
        </button>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      <p id="resume-hint" className="text-xs text-zinc-500 dark:text-zinc-400">
        PDF, DOCX, TXT, or Markdown · up to 5 MB and 10 pages. Only the extracted text is stored; the file itself is not kept.
      </p>
    </form>
  );
}
