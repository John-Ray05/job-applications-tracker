"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { createJobApplication, updateJobApplication, type ApplicationActionState } from "@/lib/application-actions";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/application-status";
import { NOTES_MAX } from "@/lib/limits";
import { validateApplicationField, type ApplicationField, type ApplicationValues, type FieldErrors } from "@/lib/schemas";
import { Alert, Button, errorTextClass, inputClass, labelClass } from "./ui";

type ApplicationFormProps = {
  mode: "create" | "edit";
  /** Required in edit mode. */
  applicationId?: string;
  initialValues?: Partial<ApplicationValues>;
  onSuccess?: (state: NonNullable<ApplicationActionState>) => void;
  /** Extra buttons next to submit (e.g. Cancel). */
  secondaryActions?: ReactNode;
};

const EMPTY: ApplicationValues = { company: "", role: "", status: "APPLIED", location: "", salary: "", jobUrl: "", appliedAt: "", notes: "" };

export function ApplicationForm({ mode, applicationId, initialValues, onSuccess, secondaryActions }: ApplicationFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const base = { ...EMPTY, ...initialValues };
  // Per-field result of on-blur validation: a message, or null meaning "checked and valid" (clears any server error).
  const [clientErrors, setClientErrors] = useState<Partial<Record<ApplicationField, string | null>>>({});
  const [notesLength, setNotesLength] = useState(base.notes.length);

  const [state, formAction, isPending] = useActionState<ApplicationActionState, FormData>(async (previous, formData) => {
    const result = mode === "create" ? await createJobApplication(previous, formData) : await updateJobApplication(previous, formData);
    setClientErrors({});
    setNotesLength(result?.success && mode === "create" ? 0 : (result?.values?.notes ?? base.notes).length);
    return result;
  }, null);

  // Values the inputs fall back to after React resets the form: the last submission on error,
  // the saved values after an edit, or blank after creating.
  const values: ApplicationValues =
    state?.values && !(state.success && mode === "create") ? { ...base, ...state.values } : base;
  const errors: FieldErrors = { ...state?.fieldErrors };
  for (const [name, message] of Object.entries(clientErrors) as Array<[ApplicationField, string | null]>) {
    if (message) errors[name] = message;
    else delete errors[name];
  }

  useEffect(() => {
    if (!state) return;
    if (state.success) {
      onSuccess?.(state);
      if (mode === "create") formRef.current?.querySelector<HTMLInputElement>("[name=company]")?.focus();
    } else if (state.fieldErrors) {
      const first = Object.keys(state.fieldErrors)[0];
      if (first) formRef.current?.querySelector<HTMLElement>(`[name=${first}]`)?.focus();
    }
    // onSuccess is intentionally not a dependency: run once per submission result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function validateOnBlur(field: ApplicationField, value: string) {
    const message = validateApplicationField(field, value);
    setClientErrors((current) => ({ ...current, [field]: message ?? null }));
  }

  const idPrefix = mode === "create" ? "new" : `edit-${applicationId}`;

  function field(name: ApplicationField, label: string, input: (props: Record<string, unknown>) => ReactNode, opts: { required?: boolean; hint?: string } = {}) {
    const error = errors[name];
    const id = `${idPrefix}-${name}`;
    const describedBy = [error ? `${id}-error` : null, opts.hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
    return (
      <div>
        <label htmlFor={id} className={labelClass}>
          {label}
          {opts.required && (
            <>
              <span aria-hidden="true" className="text-red-600"> *</span>
              <span className="sr-only"> (required)</span>
            </>
          )}
        </label>
        {input({
          id,
          name,
          defaultValue: values[name],
          className: inputClass(Boolean(error)),
          "aria-invalid": Boolean(error),
          "aria-describedby": describedBy,
          "aria-required": opts.required || undefined,
          onBlur: (event: React.FocusEvent<HTMLInputElement>) => validateOnBlur(name, event.target.value),
        })}
        {opts.hint && !error && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {opts.hint}
          </p>
        )}
        {error && (
          <p id={`${id}-error`} className={errorTextClass}>
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} noValidate className="space-y-4">
      {applicationId && <input type="hidden" name="id" value={applicationId} />}
      {state?.error && <Alert>{state.error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        {field("company", "Company", (p) => <input {...p} type="text" maxLength={120} autoComplete="organization" placeholder="Acme Corp" />, { required: true })}
        {field("role", "Role", (p) => <input {...p} type="text" maxLength={120} placeholder="Full Stack Engineer" />, { required: true })}
        {field("status", "Status", (p) => (
          <select {...p}>
            {APPLICATION_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ))}
        {field("appliedAt", "Date applied", (p) => <input {...p} type="date" />, { hint: "Leave blank to fill in automatically when you apply." })}
        {field("location", "Location", (p) => <input {...p} type="text" maxLength={120} placeholder="Remote / New York, NY" />)}
        {field("salary", "Salary range", (p) => <input {...p} type="text" maxLength={80} placeholder="$120k - $150k" />)}
      </div>
      {field("jobUrl", "Job posting URL", (p) => <input {...p} type="url" inputMode="url" placeholder="https://company.com/careers/..." />)}
      <div>
        {field("notes", "Notes", (p) => (
          <textarea
            {...p}
            rows={4}
            maxLength={NOTES_MAX}
            onChange={(event) => setNotesLength(event.target.value.length)}
            placeholder="Referral, recruiter contact, or interview notes"
          />
        ))}
        <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
          {notesLength.toLocaleString()} / {NOTES_MAX.toLocaleString()}
        </p>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {secondaryActions}
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? "Saving..." : mode === "create" ? "Add application" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
