"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { ApplicationStatus } from "@/app/generated/prisma/enums";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { LocalDate } from "@/app/components/local-date";
import { useToast } from "@/app/components/toast";
import { Button } from "@/app/components/ui";
import {
  archiveApplication,
  deletePermanently,
  moveToTrash,
  restoreFromTrash,
  unarchiveApplication,
  updateJobApplicationStatus,
  type MutationResult,
} from "@/lib/application-actions";
import { APPLICATION_STATUS_OPTIONS, getStatusMeta } from "@/lib/application-status";
import type { ListView } from "@/lib/schemas";

export type ListItem = {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  location: string | null;
  salary: string | null;
  jobUrl: string | null;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export function ApplicationListItem({ item, view }: { item: ListItem; view: ListView }) {
  const showToast = useToast();
  const [isPending, startTransition] = useTransition();
  const [status, setOptimisticStatus] = useOptimistic(item.status);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const meta = getStatusMeta(status);
  const title = `${item.role} at ${item.company}`;

  function run(action: () => Promise<MutationResult>, success: string, undo?: () => Promise<MutationResult>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        showToast(result.error, "error");
        return;
      }
      showToast(
        success,
        "success",
        undo
          ? {
              label: "Undo",
              onClick: () =>
                startTransition(async () => {
                  const undone = await undo();
                  if (!undone.ok) showToast(undone.error, "error");
                }),
            }
          : undefined
      );
    });
  }

  function changeStatus(next: ApplicationStatus) {
    startTransition(async () => {
      setOptimisticStatus(next);
      const result = await updateJobApplicationStatus(item.id, next);
      if (result.ok) showToast(`Status updated to ${getStatusMeta(next).label}.`, "success");
      else showToast(result.error, "error");
    });
  }

  return (
    <li className={`group relative rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 ${isPending ? "opacity-70" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {view === "trash" ? (
              <h3 className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{item.role}</h3>
            ) : (
              <h3 className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                <Link id={`app-${item.id}`} href={`/applications/${item.id}`} className="hover:underline hover:underline-offset-4">
                  {item.role}
                </Link>
              </h3>
            )}
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}>{meta.label}</span>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{item.company}</span>
            {item.location ? ` · ${item.location}` : ""}
            {item.salary ? ` · ${item.salary}` : ""}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {view === "trash" && item.deletedAt ? (
              <>
                Deleted <LocalDate iso={item.deletedAt} relative /> · removed permanently after 30 days
              </>
            ) : item.appliedAt ? (
              <>
                Applied <LocalDate iso={item.appliedAt} dateOnly />
              </>
            ) : (
              <>
                Saved <LocalDate iso={item.createdAt} relative />
              </>
            )}
            {view !== "trash" && (
              <>
                {" "}
                · Updated <LocalDate iso={item.updatedAt} relative />
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {view === "trash" ? (
            <>
              <Button size="sm" disabled={isPending} onClick={() => run(() => restoreFromTrash(item.id), `Restored ${title}.`)}>
                Restore
              </Button>
              <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setConfirmDelete(true)} className="text-red-700 dark:text-red-400">
                Delete forever
              </Button>
            </>
          ) : (
            <>
              <label htmlFor={`status-${item.id}`} className="sr-only">
                Status for {title}
              </label>
              <select
                id={`status-${item.id}`}
                value={status}
                disabled={isPending}
                onChange={(event) => changeStatus(event.target.value as ApplicationStatus)}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {APPLICATION_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <RowMenu
                label={`More actions for ${title}`}
                items={[
                  { label: "Open details", href: `/applications/${item.id}` },
                  ...(item.jobUrl ? [{ label: "View job posting ↗", href: item.jobUrl, external: true }] : []),
                  view === "archived"
                    ? { label: "Unarchive", onSelect: () => run(() => unarchiveApplication(item.id), `Moved ${title} back to Active.`) }
                    : {
                        label: "Archive",
                        onSelect: () => run(() => archiveApplication(item.id), `Archived ${title}.`, () => unarchiveApplication(item.id)),
                      },
                  {
                    label: "Move to trash",
                    danger: true,
                    onSelect: () => run(() => moveToTrash(item.id), `Moved ${title} to the trash.`, () => restoreFromTrash(item.id)),
                  },
                ]}
              />
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete permanently?"
        confirmLabel="Delete forever"
        pendingLabel="Deleting..."
        pending={isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          run(() => deletePermanently(item.id), `Permanently deleted ${title}.`);
        }}
      >
        <p>
          <strong className="text-zinc-900 dark:text-zinc-100">{title}</strong> and its notes, job description, cover letter, and history will be
          deleted. This can&apos;t be undone.
        </p>
      </ConfirmDialog>
    </li>
  );
}

type MenuItem = { label: string; danger?: boolean } & ({ href: string; external?: boolean } | { onSelect: () => void });

/** Small accessible overflow menu: Esc and outside click close it; arrow keys move between items. */
function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    function onDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function onKeyDown(event: React.KeyboardEvent) {
    const entries = [...(rootRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const index = entries.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      entries[(index + 1) % entries.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      entries[(index - 1 + entries.length) % entries.length]?.focus();
    }
  }

  const itemClass = (danger?: boolean) =>
    `block w-full rounded-lg px-3 py-2 text-left text-sm ${
      danger ? "text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
    }`;

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="rounded-lg border border-zinc-200 px-2 py-1 text-sm leading-none text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div role="menu" aria-label={label} className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
          {items.map((menuItem) =>
            "href" in menuItem ? (
              menuItem.external ? (
                <a key={menuItem.label} role="menuitem" href={menuItem.href} target="_blank" rel="noopener noreferrer" className={itemClass(menuItem.danger)} onClick={() => setOpen(false)}>
                  {menuItem.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <Link key={menuItem.label} role="menuitem" href={menuItem.href} className={itemClass(menuItem.danger)} onClick={() => setOpen(false)}>
                  {menuItem.label}
                </Link>
              )
            ) : (
              <button
                key={menuItem.label}
                type="button"
                role="menuitem"
                className={itemClass(menuItem.danger)}
                onClick={() => {
                  setOpen(false);
                  menuItem.onSelect();
                }}
              >
                {menuItem.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
