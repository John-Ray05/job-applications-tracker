import { z } from "zod";
import { ApplicationStatus } from "@/app/generated/prisma/enums";
import { NOTES_MAX } from "@/lib/limits";
import { optionalHttpUrl } from "@/lib/validation";

/**
 * Validation shared by client forms (instant feedback, FE-03) and server actions
 * (authoritative). Safe to import from client components: no server-only code.
 */

export const APPLICATION_FIELDS = ["company", "role", "status", "location", "salary", "jobUrl", "appliedAt", "notes"] as const;
export type ApplicationField = (typeof APPLICATION_FIELDS)[number];
export type ApplicationValues = Record<ApplicationField, string>;

const isoDate = z
  .string()
  .trim()
  .refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))), "Enter a valid date.")
  .refine((value) => value === "" || value <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), "The applied date can't be in the future.");

export const applicationSchema = z.object({
  company: z.string().trim().min(1, "Company name is required.").max(120, "Use 120 characters or fewer."),
  role: z.string().trim().min(1, "Role title is required.").max(120, "Use 120 characters or fewer."),
  status: z.nativeEnum(ApplicationStatus, { message: "Choose a valid status." }),
  location: z.string().trim().max(120, "Use 120 characters or fewer."),
  salary: z.string().trim().max(80, "Use 80 characters or fewer."),
  jobUrl: optionalHttpUrl,
  appliedAt: isoDate,
  notes: z.string().trim().max(NOTES_MAX, `Notes can be up to ${NOTES_MAX.toLocaleString("en-US")} characters.`),
});

export type FieldErrors = Partial<Record<ApplicationField, string>>;

/** Validates one field on its own, for on-blur feedback. Returns the message or undefined. */
export function validateApplicationField(field: ApplicationField, value: string): string | undefined {
  const result = applicationSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

export function collectFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as ApplicationField;
    fieldErrors[field] ??= issue.message;
  }
  return fieldErrors;
}

/** Statuses that mean the application was actually sent. */
export const APPLIED_OR_LATER: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatus.APPLIED,
  ApplicationStatus.INTERVIEWING,
  ApplicationStatus.OFFER,
  ApplicationStatus.REJECTED,
]);

export const LIST_VIEWS = ["active", "archived", "trash"] as const;
export type ListView = (typeof LIST_VIEWS)[number];

export const LIST_SORTS = ["updated", "created", "applied", "company"] as const;
export type ListSort = (typeof LIST_SORTS)[number];

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.nativeEnum(ApplicationStatus).optional().catch(undefined),
  view: z.enum(LIST_VIEWS).catch("active"),
  sort: z.enum(LIST_SORTS).catch("updated"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const PAGE_SIZE = 25;
export const TRASH_RETENTION_DAYS = 30;
