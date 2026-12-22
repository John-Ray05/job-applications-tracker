"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { useToast } from "@/app/components/toast";
import { Button } from "@/app/components/ui";
import { emptyTrash } from "@/lib/application-actions";

export function EmptyTrashButton({ count }: { count: number }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const showToast = useToast();
  if (count === 0) return null;
  return (
    <>
      <Button size="sm" variant="ghost" className="text-red-700 dark:text-red-400" onClick={() => setOpen(true)}>
        Empty trash
      </Button>
      <ConfirmDialog
        open={open}
        title={`Permanently delete ${count} application${count === 1 ? "" : "s"}?`}
        confirmLabel="Empty trash"
        pendingLabel="Deleting..."
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          startTransition(async () => {
            const result = await emptyTrash();
            setOpen(false);
            showToast(result.ok ? "Trash emptied." : result.error, result.ok ? "success" : "error");
          })
        }
      >
        <p>Everything in the trash will be deleted, including notes, cover letters, and history. This can&apos;t be undone.</p>
      </ConfirmDialog>
    </>
  );
}
