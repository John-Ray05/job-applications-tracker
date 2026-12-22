import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getApplicationDetail } from "@/lib/applications";
import { getStatusMeta } from "@/lib/application-status";
import { prisma } from "@/lib/prisma";
import { getAiConsent } from "@/lib/user-settings";
import { FREE_TIER_NOTICE, aiInputsMayBeUsedByProvider } from "@/lib/ai-disclosure";
import { LocalDate } from "@/app/components/local-date";
import { Alert, Card, PageHeader, Skeleton } from "@/app/components/ui";
import { CoverLetterPanel } from "./cover-letter-panel";
import { EditApplication, LifecycleActions } from "./detail-client";

type Params = Promise<{ id: string }>;

async function DetailContent({ params }: { params: Params }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;
  const { id } = await params;
  if (!id || id.length > 64) notFound();

  const [application, resume, consent] = await Promise.all([
    getApplicationDetail(userId, id),
    prisma.user.findUnique({ where: { id: userId }, select: { resumeFileName: true, emailVerified: true } }),
    getAiConsent(userId),
  ]);
  if (!application) notFound();

  const meta = getStatusMeta(application.status);
  const title = `${application.role} at ${application.company}`;
  const deleted = Boolean(application.deletedAt);
  const archived = Boolean(application.archivedAt);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow={
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link href="/dashboard" className="hover:text-zinc-800 hover:underline dark:hover:text-zinc-200">
                  Applications
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="truncate">
                {application.company}
              </li>
            </ol>
          </nav>
        }
        title={application.role}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{application.company}</span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}>{meta.label}</span>
            {archived && !deleted && <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">Archived</span>}
          </span>
        }
        actions={<LifecycleActions id={application.id} title={title} archived={archived} deleted={deleted} />}
      />

      {deleted && (
        <Alert variant="warning">
          This application is in the trash and will be permanently deleted 30 days after it was removed. Restore it to make changes.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Card aria-labelledby="edit-title">
            <h2 id="edit-title" className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Details
            </h2>
            {deleted ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <Item label="Location" value={application.location} />
                <Item label="Salary" value={application.salary} />
                <Item label="Notes" value={application.notes} />
              </dl>
            ) : (
              <EditApplication
                id={application.id}
                values={{
                  company: application.company,
                  role: application.role,
                  status: application.status,
                  location: application.location ?? "",
                  salary: application.salary ?? "",
                  jobUrl: application.jobUrl ?? "",
                  appliedAt: application.appliedAt ? application.appliedAt.toISOString().slice(0, 10) : "",
                  notes: application.notes ?? "",
                }}
              />
            )}
          </Card>

          {!deleted && (
            <Card aria-labelledby="letter-title">
              <h2 id="letter-title" className="mb-1 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                AI cover letter
              </h2>
              <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">Paste the job description to draft a letter based on your resume.</p>
              <CoverLetterPanel
                application={{ id: application.id, jobDescription: application.jobDescription, coverLetter: application.coverLetter }}
                initialConsent={consent.status}
                hasResume={Boolean(resume?.resumeFileName)}
                emailVerified={Boolean(resume?.emailVerified)}
                providerNotice={aiInputsMayBeUsedByProvider() ? FREE_TIER_NOTICE : undefined}
              />
            </Card>
          )}
        </div>

        <aside className="space-y-6">
          <Card aria-labelledby="timeline-title" className="p-5">
            <h2 id="timeline-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Timeline
            </h2>
            <ol className="mt-4 space-y-4 border-l border-zinc-200 pl-4 dark:border-zinc-800">
              {application.statusChanges.map((change) => {
                const to = getStatusMeta(change.toStatus);
                return (
                  <li key={change.id} className="relative">
                    <span aria-hidden="true" className="absolute -left-[1.3rem] top-1.5 size-2.5 rounded-full border-2 border-white bg-brand-500 dark:border-zinc-900" />
                    <p className="text-sm text-zinc-800 dark:text-zinc-200">
                      {change.fromStatus ? (
                        <>
                          {getStatusMeta(change.fromStatus).label} → <span className="font-medium">{to.label}</span>
                        </>
                      ) : (
                        <>
                          Added as <span className="font-medium">{to.label}</span>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      <LocalDate iso={change.changedAt.toISOString()} relative />
                    </p>
                  </li>
                );
              })}
            </ol>
          </Card>

          <Card className="p-5">
            <dl className="space-y-3 text-sm">
              <Item label="Date applied" value={application.appliedAt ? <LocalDate iso={application.appliedAt.toISOString()} dateOnly /> : "Not yet"} />
              <Item label="Added" value={<LocalDate iso={application.createdAt.toISOString()} />} />
              <Item label="Last updated" value={<LocalDate iso={application.updatedAt.toISOString()} relative />} />
              {application.jobUrl && (
                <Item
                  label="Job posting"
                  value={
                    <a href={application.jobUrl} target="_blank" rel="noopener noreferrer" className="break-all text-brand-700 underline underline-offset-2 dark:text-brand-100">
                      Open posting<span className="sr-only"> (opens in a new tab)</span> ↗
                    </a>
                  }
                />
              )}
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-zinc-800 dark:text-zinc-200">{value || "—"}</dd>
    </div>
  );
}

export default function ApplicationDetailPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading application">
          <Skeleton className="h-12 w-72" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Skeleton className="h-96" />
            <Skeleton className="h-64" />
          </div>
        </div>
      }
    >
      <DetailContent params={params} />
    </Suspense>
  );
}
