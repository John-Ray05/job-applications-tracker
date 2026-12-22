"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function format(date: Date, relative: boolean): string {
  if (relative) {
    const days = Math.round((date.getTime() - Date.now()) / 86_400_000);
    if (Math.abs(days) < 7) {
      if (days === 0) return "today";
      return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(days, "day");
    }
  }
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

/**
 * FE-08: formats a date in the viewer's own locale and timezone. The server renders a
 * UTC fallback; the browser replaces it after hydration, so there is no mismatch warning.
 */
export function LocalDate({ iso, relative = false, dateOnly = false }: { iso: string; relative?: boolean; dateOnly?: boolean }) {
  const date = new Date(iso);
  // Date-only values are stored at 12:00 UTC and must not shift days with the viewer's timezone.
  const tzOptions: Intl.DateTimeFormatOptions = dateOnly ? { timeZone: "UTC" } : {};
  const label = useSyncExternalStore(
    subscribe,
    () => (dateOnly ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", ...tzOptions }).format(date) : format(date, relative)),
    () => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date)
  );
  const full = useSyncExternalStore(
    subscribe,
    () => new Intl.DateTimeFormat(undefined, { dateStyle: "full", ...(dateOnly ? tzOptions : { timeStyle: "short" }) }).format(date),
    () => iso
  );
  return (
    <time dateTime={iso} title={full}>
      {label}
    </time>
  );
}
