"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApplicationForm } from "@/app/components/application-form";
import { useToast } from "@/app/components/toast";
import { Button } from "@/app/components/ui";

/** UX-01: adding an application happens in a dialog so the list stays the main content. */
export function NewApplicationDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  // Remount the form each time the dialog opens so it starts empty.
  const [formKey, setFormKey] = useState(0);
  const showToast = useToast();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Keyboard shortcut: "n" opens the dialog when not typing in a field.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key !== "n" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest("input, textarea, select, [contenteditable=true], dialog")) return;
      event.preventDefault();
      setFormKey((key) => key + 1);
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button
        variant="primary"
        onClick={() => {
          setFormKey((key) => key + 1);
          setOpen(true);
        }}
        aria-keyshortcuts="n"
      >
        <span aria-hidden="true">+</span> New application
      </Button>
      <dialog
        ref={ref}
        aria-labelledby="new-application-title"
        onClose={() => setOpen(false)}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-zinc-950/50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h2 id="new-application-title" className="text-lg font-semibold">
            New application
          </h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            ✕
          </button>
        </div>
        <div className="px-6 py-5">
          {open && (
            <ApplicationForm
              key={formKey}
              mode="create"
              secondaryActions={
                <Button variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              }
              onSuccess={(state) => {
                setOpen(false);
                showToast("Application added.", "success");
                if (state.id) {
                  // Bring the new row into view once the list re-renders.
                  setTimeout(() => document.getElementById(`app-${state.id}`)?.focus(), 300);
                }
              }}
            />
          )}
          <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
            Tip: press <kbd className="rounded border border-zinc-300 px-1 dark:border-zinc-700">N</kbd> anywhere on this page to add an application.{" "}
            <Link href="/settings" className="underline underline-offset-2">
              Import your resume
            </Link>{" "}
            to draft cover letters.
          </p>
        </div>
      </dialog>
    </>
  );
}
