import type { Prisma } from "@/app/generated/prisma/client";
import { ApplicationStatus } from "@/app/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { APPLIED_OR_LATER, PAGE_SIZE, TRASH_RETENTION_DAYS, type ListQuery } from "@/lib/schemas";

/** Read-side queries. Every query is scoped to the given userId. */

const LIST_SELECT = {
  id: true,
  company: true,
  role: true,
  status: true,
  location: true,
  salary: true,
  jobUrl: true,
  notes: true,
  appliedAt: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  deletedAt: true,
} satisfies Prisma.JobApplicationSelect;

export type ApplicationListItem = Prisma.JobApplicationGetPayload<{ select: typeof LIST_SELECT }>;

function viewFilter(view: ListQuery["view"]): Prisma.JobApplicationWhereInput {
  if (view === "trash") return { deletedAt: { not: null } };
  if (view === "archived") return { deletedAt: null, archivedAt: { not: null } };
  return { deletedAt: null, archivedAt: null };
}

function orderBy(sort: ListQuery["sort"], view: ListQuery["view"]): Prisma.JobApplicationOrderByWithRelationInput[] {
  if (view === "trash") return [{ deletedAt: "desc" }];
  switch (sort) {
    case "created":
      return [{ createdAt: "desc" }];
    case "applied":
      return [{ appliedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }];
    case "company":
      return [{ company: "asc" }, { role: "asc" }];
    default:
      return [{ updatedAt: "desc" }];
  }
}

export async function listApplications(userId: string, query: ListQuery) {
  const where: Prisma.JobApplicationWhereInput = {
    userId,
    ...viewFilter(query.view),
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { company: { contains: query.q, mode: "insensitive" } },
            { role: { contains: query.q, mode: "insensitive" } },
            { location: { contains: query.q, mode: "insensitive" } },
            { notes: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.jobApplication.findMany({
      where,
      select: LIST_SELECT,
      orderBy: orderBy(query.sort, query.view),
      skip: (query.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.jobApplication.count({ where }),
  ]);
  return { items, total, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export type DashboardMetrics = {
  byStatus: Record<ApplicationStatus, number>;
  active: number;
  archived: number;
  trash: number;
  appliedThisWeek: number;
  /** Share of sent applications that got past "Applied" (interview, offer, or rejection). Null with no data. */
  responseRate: number | null;
};

export async function getDashboardMetrics(userId: string): Promise<DashboardMetrics> {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [grouped, archived, trash, appliedThisWeek] = await Promise.all([
    prisma.jobApplication.groupBy({
      by: ["status"],
      where: { userId, deletedAt: null, archivedAt: null },
      _count: { _all: true },
    }),
    prisma.jobApplication.count({ where: { userId, deletedAt: null, archivedAt: { not: null } } }),
    prisma.jobApplication.count({ where: { userId, deletedAt: { not: null } } }),
    prisma.jobApplication.count({ where: { userId, deletedAt: null, appliedAt: { gte: weekAgo } } }),
  ]);

  const byStatus = Object.fromEntries(Object.values(ApplicationStatus).map((status) => [status, 0])) as Record<ApplicationStatus, number>;
  for (const row of grouped) byStatus[row.status] = row._count._all;
  const active = Object.values(byStatus).reduce((sum, n) => sum + n, 0);

  const sent = [...APPLIED_OR_LATER].reduce((sum, status) => sum + byStatus[status], 0);
  const responded = byStatus.INTERVIEWING + byStatus.OFFER + byStatus.REJECTED;
  return { byStatus, active, archived, trash, appliedThisWeek, responseRate: sent > 0 ? responded / sent : null };
}

export async function getApplicationDetail(userId: string, id: string) {
  return prisma.jobApplication.findFirst({
    where: { id, userId },
    select: {
      ...LIST_SELECT,
      jobDescription: true,
      coverLetter: true,
      statusChanges: { orderBy: { changedAt: "desc" }, select: { id: true, fromStatus: true, toStatus: true, changedAt: true } },
    },
  });
}

/** Permanently removes trashed applications older than the retention window. Cheap; runs on dashboard load. */
export async function purgeExpiredTrash(userId: string): Promise<void> {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 86_400_000);
  await prisma.jobApplication.deleteMany({ where: { userId, deletedAt: { lt: cutoff } } });
}
