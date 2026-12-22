"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { ApplicationStatus } from "@/app/generated/prisma/enums";
import { genericErrorMessage, reportError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  APPLICATION_FIELDS,
  APPLIED_OR_LATER,
  applicationSchema,
  collectFieldErrors,
  type ApplicationValues,
  type FieldErrors,
} from "@/lib/schemas";

export type ApplicationActionState = {
  error?: string;
  fieldErrors?: FieldErrors;
  /** Submitted values, returned on failure so the form can keep the user's input. */
  values?: Partial<ApplicationValues>;
  success?: boolean;
  /** Id of the created or updated application. */
  id?: string;
} | null;

/** Result of a mutation that is not tied to a form. */
export type MutationResult = { ok: true } | { ok: false; error: string };

const idSchema = z.string().min(1).max(64);

async function requireUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  return session.user.id;
}

function readValues(formData: FormData): ApplicationValues {
  const values = Object.fromEntries(
    APPLICATION_FIELDS.map((field) => {
      const value = formData.get(field);
      return [field, typeof value === "string" ? value : ""];
    })
  ) as ApplicationValues;
  if (!values.status) values.status = ApplicationStatus.APPLIED;
  return values;
}

/** Date-only input is stored at 12:00 UTC so it shows as the same calendar day in every timezone. */
function dateFromInput(value: string): Date {
  return new Date(`${value}T12:00:00Z`);
}

function revalidateApplication(id?: string) {
  revalidatePath("/dashboard");
  if (id) revalidatePath(`/applications/${id}`);
}

async function mutate(action: string, userId: string, run: () => Promise<boolean>, id?: string): Promise<MutationResult> {
  try {
    const found = await run();
    if (!found) return { ok: false, error: "That application no longer exists." };
  } catch (error) {
    const ref = reportError(error, { action, userId });
    return { ok: false, error: genericErrorMessage(ref) };
  }
  revalidateApplication(id);
  return { ok: true };
}

export async function createJobApplication(
  _prevState: ApplicationActionState,
  formData: FormData
): Promise<ApplicationActionState> {
  const userId = await requireUserId();
  const values = readValues(formData);

  const parsed = applicationSchema.safeParse(values);
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: collectFieldErrors(parsed.error), values };
  }

  const data = parsed.data;
  const appliedAt = data.appliedAt ? dateFromInput(data.appliedAt) : APPLIED_OR_LATER.has(data.status) ? new Date() : null;
  try {
    const created = await prisma.jobApplication.create({
      data: {
        userId,
        company: data.company,
        role: data.role,
        status: data.status,
        location: data.location || null,
        salary: data.salary || null,
        jobUrl: data.jobUrl || null,
        notes: data.notes || null,
        appliedAt,
        statusChanges: { create: { fromStatus: null, toStatus: data.status } },
      },
      select: { id: true },
    });
    revalidateApplication();
    return { success: true, id: created.id };
  } catch (error) {
    const ref = reportError(error, { action: "createJobApplication", userId });
    return { error: genericErrorMessage(ref), values };
  }
}

export async function updateJobApplication(
  _prevState: ApplicationActionState,
  formData: FormData
): Promise<ApplicationActionState> {
  const userId = await requireUserId();
  const id = idSchema.safeParse(formData.get("id"));
  const values = readValues(formData);
  if (!id.success) return { error: "That application couldn't be found.", values };

  const parsed = applicationSchema.safeParse(values);
  if (!parsed.success) {
    return { error: "Please fix the highlighted fields.", fieldErrors: collectFieldErrors(parsed.error), values };
  }
  const data = parsed.data;

  try {
    const existing = await prisma.jobApplication.findFirst({
      where: { id: id.data, userId },
      select: { status: true, appliedAt: true },
    });
    if (!existing) return { error: "That application no longer exists.", values };

    const statusChanged = existing.status !== data.status;
    const becameApplied = statusChanged && APPLIED_OR_LATER.has(data.status) && !APPLIED_OR_LATER.has(existing.status);
    const appliedAt = data.appliedAt ? dateFromInput(data.appliedAt) : becameApplied ? new Date() : null;

    await prisma.jobApplication.update({
      where: { id: id.data, userId },
      data: {
        company: data.company,
        role: data.role,
        status: data.status,
        location: data.location || null,
        salary: data.salary || null,
        jobUrl: data.jobUrl || null,
        notes: data.notes || null,
        appliedAt,
        ...(statusChanged ? { statusChanges: { create: { fromStatus: existing.status, toStatus: data.status } } } : {}),
      },
      select: { id: true },
    });
  } catch (error) {
    const ref = reportError(error, { action: "updateJobApplication", userId });
    return { error: genericErrorMessage(ref), values };
  }

  revalidateApplication(id.data);
  return { success: true, id: id.data, values };
}

export async function updateJobApplicationStatus(
  applicationId: string,
  status: ApplicationStatus
): Promise<MutationResult> {
  const userId = await requireUserId();
  const parsedId = idSchema.safeParse(applicationId);
  const parsedStatus = z.nativeEnum(ApplicationStatus).safeParse(status);
  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, error: "That status change isn't valid." };
  }
  const next = parsedStatus.data;

  return mutate(
    "updateJobApplicationStatus",
    userId,
    async () => {
      const existing = await prisma.jobApplication.findFirst({
        where: { id: parsedId.data, userId, deletedAt: null },
        select: { status: true, appliedAt: true },
      });
      if (!existing) return false;
      if (existing.status === next) return true;
      await prisma.jobApplication.update({
        where: { id: parsedId.data, userId },
        data: {
          status: next,
          ...(APPLIED_OR_LATER.has(next) && !existing.appliedAt ? { appliedAt: new Date() } : {}),
          statusChanges: { create: { fromStatus: existing.status, toStatus: next } },
        },
        select: { id: true },
      });
      return true;
    },
    parsedId.data
  );
}

async function setLifecycle(action: string, applicationId: string, where: object, data: { archivedAt?: Date | null; deletedAt?: Date | null }) {
  const userId = await requireUserId();
  const parsedId = idSchema.safeParse(applicationId);
  if (!parsedId.success) return { ok: false, error: "That application couldn't be found." } as const;
  return mutate(
    action,
    userId,
    async () => (await prisma.jobApplication.updateMany({ where: { id: parsedId.data, userId, ...where }, data })).count > 0,
    parsedId.data
  );
}

export async function archiveApplication(applicationId: string): Promise<MutationResult> {
  return setLifecycle("archiveApplication", applicationId, { deletedAt: null }, { archivedAt: new Date() });
}

export async function unarchiveApplication(applicationId: string): Promise<MutationResult> {
  return setLifecycle("unarchiveApplication", applicationId, { deletedAt: null }, { archivedAt: null });
}

/** Soft delete: moves to the trash, where it stays for 30 days. */
export async function moveToTrash(applicationId: string): Promise<MutationResult> {
  return setLifecycle("moveToTrash", applicationId, { deletedAt: null }, { deletedAt: new Date() });
}

export async function restoreFromTrash(applicationId: string): Promise<MutationResult> {
  return setLifecycle("restoreFromTrash", applicationId, { deletedAt: { not: null } }, { deletedAt: null });
}

/** Permanent delete. Only allowed for items already in the trash. */
export async function deletePermanently(applicationId: string): Promise<MutationResult> {
  const userId = await requireUserId();
  const parsedId = idSchema.safeParse(applicationId);
  if (!parsedId.success) return { ok: false, error: "That application couldn't be found." };
  return mutate(
    "deletePermanently",
    userId,
    async () => (await prisma.jobApplication.deleteMany({ where: { id: parsedId.data, userId, deletedAt: { not: null } } })).count > 0
  );
}

export async function emptyTrash(): Promise<MutationResult> {
  const userId = await requireUserId();
  return mutate("emptyTrash", userId, async () => {
    await prisma.jobApplication.deleteMany({ where: { userId, deletedAt: { not: null } } });
    return true;
  });
}
