"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/application-status";
import type { ListView } from "@/lib/schemas";
import { inputClass } from "@/app/components/ui";

const SORT_OPTIONS = [
  { value: "updated", label: "Recently updated" },
  { value: "created", label: "Recently added" },
  { value: "applied", label: "Date applied" },
  { value: "company", label: "Company A–Z" },
];

export function ListToolbar({ counts }: { counts: { active: number; archived: number; trash: number } }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const searchRef = useRef<HTMLInputElement>(null);
  const view = (params.get("view") as ListView | null) ?? "active";

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page"); // any filter change starts from page 1
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  // Debounced search as you type.
  useEffect(() => {
    if ((params.get("q") ?? "") === query) return;
    const timeout = setTimeout(() => update({ q: query.trim() || null }), 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // "/" focuses search.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || (event.target as HTMLElement).closest("input, textarea, select, dialog")) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tabs: Array<{ view: ListView; label: string; count: number }> = [
    { view: "active", label: "Active", count: counts.active },
    { view: "archived", label: "Archived", count: counts.archived },
    { view: "trash", label: "Trash", count: counts.trash },
  ];

  return (
    <div className="space-y-3">
      <nav aria-label="Application lists" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {tabs.map((tab) => {
          const selected = view === tab.view;
          return (
            <Link
              key={tab.view}
              href={tab.view === "active" ? pathname : `${pathname}?view=${tab.view}`}
              aria-current={selected ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
                selected
                  ? "border-brand-600 text-zinc-900 dark:border-brand-500 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {tab.label} <span className="tabular-nums text-zinc-400">{tab.count}</span>
            </Link>
          );
        })}
      </nav>

      <div role="search" className="flex flex-col gap-2 sm:flex-row sm:items-center" aria-busy={isPending}>
        <label htmlFor="search" className="sr-only">
          Search applications
        </label>
        <input
          ref={searchRef}
          id="search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search company, role, location, notes…  ( / )"
          aria-keyshortcuts="/"
          className={inputClass(false, "sm:flex-1")}
        />
        {view !== "trash" && (
          <>
            <label htmlFor="status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="status-filter"
              value={params.get("status") ?? ""}
              onChange={(event) => update({ status: event.target.value || null })}
              className={inputClass(false, "sm:w-44")}
            >
              <option value="">All statuses</option>
              {APPLICATION_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <label htmlFor="sort" className="sr-only">
              Sort by
            </label>
            <select
              id="sort"
              value={params.get("sort") ?? "updated"}
              onChange={(event) => update({ sort: event.target.value === "updated" ? null : event.target.value })}
              className={inputClass(false, "sm:w-48")}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    </div>
  );
}
