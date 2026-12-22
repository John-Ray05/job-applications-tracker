"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApplicationForm } from "@/app/components/application-form";
import { useToast } from "@/app/components/toast";
import { Button } from "@/app/components/ui";
import {
  archiveApplication,
  moveToTrash,
  restoreFromTrash,
  unarchiveApplication,
  type MutationResult,
} from "@/lib/application-actions";
import type { ApplicationValues } from "@/lib/schemas";

export function EditApplication({ id, values }: { id: string; values: ApplicationValues }) {
  const showToast = useToast();
  return <ApplicationForm mode="edit" applicationId={id} initialValues={values} onSuccess={() => showToast("Changes saved.", "success")} />;
}

export function LifecycleActions({ id, title, archived, deleted }: { id: string; title: string; archived: boolean; deleted: boolean }) {
  const [pending, startTransition] = useTransition();
  const showToast = useToast();
  const router = useRouter();

  function run(action: () => Promise<MutationResult>, message: string, opts: { undo?: () => Promise<MutationResult>; thenGoTo?: string } = {}) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        showToast(result.error, "error");
        return;
      }
      showToast(
        message,
        "success",
        opts.undo
          ? {
              label: "Undo",
              onClick: () =>
                startTransition(async () => {
                  const undone = await opts.undo!();
                  if (!undone.ok) showToast(undone.error, "error");
                  else if (opts.thenGoTo) router.push(`/applications/${id}`);
                }),
            }
          : undefined
      );
      if (opts.thenGoTo) router.push(opts.thenGoTo);
    });
  }

  if (deleted) {
    return (
      <Button variant="primary" disabled={pending} onClick={() => run(() => restoreFromTrash(id), `Restored ${title}.`)}>
        Restore from trash
      </Button>
    );
  }
  return (
    <>
      {archived ? (
        <Button disabled={pending} onClick={() => run(() => unarchiveApplication(id), "Moved back to Active.")}>
          Unarchive
        </Button>
      ) : (
        <Button disabled={pending} onClick={() => run(() => archiveApplication(id), "Archived.", { undo: () => unarchiveApplication(id) })}>
          Archive
        </Button>
      )}
      <Button
        variant="ghost"
        className="text-red-700 dark:text-red-400"
        disabled={pending}
        onClick={() => run(() => moveToTrash(id), `Moved ${title} to the trash.`, { undo: () => restoreFromTrash(id), thenGoTo: "/dashboard" })}
      >
        Move to trash
      </Button>
    </>
  );
}
