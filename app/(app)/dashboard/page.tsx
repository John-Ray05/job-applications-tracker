import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDashboardMetrics, listApplications, purgeExpiredTrash } from "@/lib/applications";
import { getStatusMeta } from "@/lib/application-status";
import { reportError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { listQuerySchema, type ListQuery } from "@/lib/schemas";
import { Alert, PageHeader, Skeleton, buttonClass } from "@/app/components/ui";
import { ApplicationListItem } from "./application-list-item";
import { EmptyTrashButton } from "./empty-trash-button";
import { ListToolbar } from "./list-toolbar";
import { Metrics } from "./metrics";
import { NewApplicationDialog } from "./new-application-dialog";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const raw = await searchParams;
  const query: ListQuery = listQuerySchema.parse({
    q: first(raw.q) ?? "",
    status: first(raw.status),
    view: first(raw.view),
    sort: first(raw.sort),
    page: first(raw.page),
  });

  await purgeExpiredTrash(userId).catch((error) => reportError(error, { action: "purgeExpiredTrash", userId }));

  const [metrics, list, resume] = await Promise.all([
    getDashboardMetrics(userId),
    listApplications(userId, query),
    prisma.user.findUnique({ where: { id: userId }, select: { resumeFileName: true } }),
  ]);

  const firstName = session.user.name?.split(" ")[0];
  const filtered = Boolean(query.q || query.status);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Applications"
        description={firstName ? `Welcome back, ${firstName}.` : undefined}
        actions={<NewApplicationDialog />}
      />

      {!resume?.resumeFileName && (
        <Alert variant="info">
          Import your resume in{" "}
          <Link href="/settings#resume" className="font-medium underline underline-offset-2">
            Settings
          </Link>{" "}
          to draft tailored cover letters with AI.
        </Alert>
      )}

      <Metrics metrics={metrics} activeStatus={query.view === "active" ? query.status : undefined} />

      <section aria-labelledby="list-title" className="space-y-4">
        <h2 id="list-title" className="sr-only">
          Application list
        </h2>
        <Suspense fallback={<Skeleton className="h-20" />}>
          <ListToolbar counts={{ active: metrics.active, archived: metrics.archived, trash: metrics.trash }} />
        </Suspense>

        <div className="flex items-center justify-between text-sm text-zinc-600 dark:text-zinc-400">
          <p aria-live="polite">
            {list.total.toLocaleString()} {list.total === 1 ? "application" : "applications"}
            {query.status ? ` · ${getStatusMeta(query.status).label}` : ""}
            {query.q ? ` matching “${query.q}”` : ""}
          </p>
          {query.view === "trash" && <EmptyTrashButton count={metrics.trash} />}
        </div>

        {list.items.length === 0 ? (
          <EmptyState view={query.view} filtered={filtered} />
        ) : (
          <ul className="space-y-3">
            {list.items.map((item) => (
              <ApplicationListItem
                key={item.id}
                view={query.view}
                item={{
                  id: item.id,
                  company: item.company,
                  role: item.role,
                  status: item.status,
                  location: item.location,
                  salary: item.salary,
                  jobUrl: item.jobUrl,
                  appliedAt: item.appliedAt?.toISOString() ?? null,
                  createdAt: item.createdAt.toISOString(),
                  updatedAt: item.updatedAt.toISOString(),
                  deletedAt: item.deletedAt?.toISOString() ?? null,
                }}
              />
            ))}
          </ul>
        )}

        {list.pageCount > 1 && <Pagination query={query} pageCount={list.pageCount} />}
      </section>
    </div>
  );
}

function hrefFor(query: ListQuery, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.view !== "active") params.set("view", query.view);
  if (query.sort !== "updated") params.set("sort", query.sort);
  if (page > 1) params.set("page", String(page));
  return `/dashboard${params.size ? `?${params}` : ""}`;
}

function Pagination({ query, pageCount }: { query: ListQuery; pageCount: number }) {
  const page = Math.min(query.page, pageCount);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 pt-2">
      {page > 1 ? (
        <Link href={hrefFor(query, page - 1)} className={buttonClass("secondary", "sm")}>
          ← Previous
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Page {page} of {pageCount}
      </p>
      {page < pageCount ? (
        <Link href={hrefFor(query, page + 1)} className={buttonClass("secondary", "sm")}>
          Next →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

function EmptyState({ view, filtered }: { view: ListQuery["view"]; filtered: boolean }) {
  const content = filtered
    ? { title: "No matching applications", body: "Try a different search or clear the filters.", action: <Link href={view === "active" ? "/dashboard" : `/dashboard?view=${view}`} className={buttonClass("secondary")}>Clear filters</Link> }
    : view === "trash"
      ? { title: "Trash is empty", body: "Applications you delete stay here for 30 days before they're removed for good." }
      : view === "archived"
        ? { title: "Nothing archived", body: "Archive closed applications to keep your active list focused." }
        : { title: "Track your first application", body: "Add a job you've applied to, or one you're saving for later. Press N to start." };
  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
      <div aria-hidden="true" className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-brand-50 text-xl dark:bg-brand-950">
        {view === "trash" ? "🗑" : view === "archived" ? "📦" : "📋"}
      </div>
      <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{content.title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-400">{content.body}</p>
      {"action" in content && <div className="mt-4">{content.action}</div>}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading applications">
      <Skeleton className="h-9 w-48" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-16" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-24" />
      ))}
    </div>
  );
}

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
