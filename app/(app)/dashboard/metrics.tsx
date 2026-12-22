import Link from "next/link";
import type { ApplicationStatus } from "@/app/generated/prisma/enums";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/application-status";
import type { DashboardMetrics } from "@/lib/applications";

/** Bar segment colours per status, matching the badge hues. */
const SEGMENT: Record<ApplicationStatus, string> = {
  SAVED: "bg-zinc-400 dark:bg-zinc-500",
  APPLIED: "bg-blue-500",
  INTERVIEWING: "bg-amber-500",
  OFFER: "bg-emerald-500",
  REJECTED: "bg-red-500",
  WITHDRAWN: "bg-zinc-300 dark:bg-zinc-700",
};

export function Metrics({ metrics, activeStatus }: { metrics: DashboardMetrics; activeStatus?: ApplicationStatus }) {
  const { byStatus, active } = metrics;
  return (
    <section aria-labelledby="metrics-title" className="space-y-4">
      <h2 id="metrics-title" className="sr-only">
        Summary
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Active" value={active.toLocaleString()} />
        <Stat label="Applied this week" value={metrics.appliedThisWeek.toLocaleString()} />
        <Stat
          label="Response rate"
          value={metrics.responseRate === null ? "—" : `${Math.round(metrics.responseRate * 100)}%`}
          hint="Share of sent applications that reached an interview, offer, or rejection."
        />
        <Stat label="Offers" value={byStatus.OFFER.toLocaleString()} />
      </div>

      {active > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden="true">
            {APPLICATION_STATUS_OPTIONS.map((option) =>
              byStatus[option.value] > 0 ? (
                <div key={option.value} className={SEGMENT[option.value]} style={{ width: `${(byStatus[option.value] / active) * 100}%` }} />
              ) : null
            )}
          </div>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filter by status">
            {APPLICATION_STATUS_OPTIONS.map((option) => {
              const selected = activeStatus === option.value;
              return (
                <li key={option.value}>
                  <Link
                    href={selected ? "/dashboard" : `/dashboard?status=${option.value}`}
                    aria-current={selected ? "true" : undefined}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-brand-500 bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-100"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <span aria-hidden="true" className={`size-2 rounded-full ${SEGMENT[option.value]}`} />
                    {option.label}
                    <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{byStatus[option.value]}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900" title={hint}>
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{value}</p>
    </div>
  );
}
