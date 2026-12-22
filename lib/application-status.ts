import { ApplicationStatus } from "@/app/generated/prisma/enums";

export const APPLICATION_STATUS_OPTIONS: Array<{
  value: ApplicationStatus;
  label: string;
  badgeClass: string;
}> = [
  {
    value: ApplicationStatus.SAVED,
    label: "Saved",
    badgeClass: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  {
    value: ApplicationStatus.APPLIED,
    label: "Applied",
    badgeClass: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  },
  {
    value: ApplicationStatus.INTERVIEWING,
    label: "Interviewing",
    badgeClass: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  {
    value: ApplicationStatus.OFFER,
    label: "Offer",
    badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  {
    value: ApplicationStatus.REJECTED,
    label: "Rejected",
    badgeClass: "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
  },
  {
    value: ApplicationStatus.WITHDRAWN,
    label: "Withdrawn",
    badgeClass: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
  },
];

export function getStatusMeta(status: ApplicationStatus) {
  return (
    APPLICATION_STATUS_OPTIONS.find((option) => option.value === status) ??
    APPLICATION_STATUS_OPTIONS[1]
  );
}
