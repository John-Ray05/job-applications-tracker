import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getAiConsent } from "@/lib/user-settings";
import { FREE_TIER_NOTICE, aiInputsMayBeUsedByProvider } from "@/lib/ai-disclosure";
import Link from "next/link";
import { buttonClass, PageHeader, Skeleton } from "@/app/components/ui";
import { ResumeImport } from "./resume-import";
import { AiConsentControls, ChangePasswordForm, DeleteAccountForm, ResumeControls, SignOutEverywhereControl } from "./settings-controls";

function Section({ id, title, description, children, danger = false }: { id: string; title: string; description?: string; children: ReactNode; danger?: boolean }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-20 rounded-2xl border bg-white p-6 shadow-sm dark:bg-zinc-900 ${danger ? "border-red-200 dark:border-red-900/60" : "border-zinc-200 dark:border-zinc-800"}`}
    >
      <h2 id={`${id}-title`} className={`text-lg font-semibold ${danger ? "text-red-700 dark:text-red-300" : "text-zinc-900 dark:text-zinc-100"}`}>
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

const SECTIONS = [
  { id: "resume", label: "Resume" },
  { id: "ai", label: "AI cover letters" },
  { id: "security", label: "Password & sessions" },
  { id: "data", label: "Your data" },
  { id: "delete", label: "Delete account" },
];

async function SettingsContent() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/settings");
  const userId = session.user.id;

  const [user, consent] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, passwordHash: true, resumeFileName: true },
    }),
    getAiConsent(userId),
  ]);
  if (!user) redirect("/login");

  const grantedAt =
    consent.status === "granted"
      ? consent.at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
      : null;
  const usesPassword = Boolean(user.passwordHash);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <PageHeader title="Settings" description={`${user.name ? `${user.name} · ` : ""}${user.email}`} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-20 space-y-1 text-sm">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="block rounded-lg px-3 py-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="max-w-3xl space-y-6">
          <Section id="resume" title="Resume" description="Used only to draft cover letters.">
            <ResumeControls fileName={user.resumeFileName} />
            <ResumeImport hasResume={Boolean(user.resumeFileName)} />
          </Section>

          <Section id="ai" title="AI cover letters" description="Choose whether your resume and job descriptions may be sent to Google Gemini.">
            <AiConsentControls status={consent.status} grantedAt={grantedAt} />
            {aiInputsMayBeUsedByProvider() && <p className="text-sm text-amber-800 dark:text-amber-300">{FREE_TIER_NOTICE}</p>}
          </Section>

          <Section id="security" title="Password & sessions">
            {usesPassword ? (
              <>
                <ChangePasswordForm />
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Forgot your current password?{" "}
                  <Link href="/forgot-password" className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100">
                    Reset it by email
                  </Link>
                </p>
              </>
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">You sign in with Google or GitHub, so there&apos;s no password to manage here.</p>
            )}
            <hr className="border-zinc-200 dark:border-zinc-800" />
            <SignOutEverywhereControl />
          </Section>

          <Section id="data" title="Your data" description="Download everything stored in your account as a JSON file.">
            <a href="/api/account/export" download className={buttonClass("secondary")}>
              Download my data
            </a>
          </Section>

          <Section id="delete" title="Delete account" danger>
            <DeleteAccountForm email={user.email} usesPassword={usesPassword} />
          </Section>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading settings">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-48 max-w-3xl" />
          <Skeleton className="h-32 max-w-3xl" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
