import { Suspense } from "react";
import Link from "next/link";
import { auth } from "@/auth";
import { buttonClass } from "@/app/components/ui";

async function HeroActions() {
  const session = await auth();
  if (session?.user) {
    return (
      <Link href="/dashboard" className={buttonClass("primary", "md", "px-5 py-2.5")}>
        Open your applications →
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href="/register" className={buttonClass("primary", "md", "px-5 py-2.5")}>
        Start tracking for free
      </Link>
      <Link href="/login" className={buttonClass("secondary", "md", "px-5 py-2.5")}>
        Sign in
      </Link>
    </div>
  );
}

async function DeletedNotice({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  if (deleted !== "1") return null;
  return (
    <p role="status" className="mb-8 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
      Your account and all of its data have been deleted.
    </p>
  );
}

const FEATURES = [
  {
    title: "Every application in one place",
    body: "Company, role, salary, links, and notes, with search and filters that keep a long job hunt manageable.",
    icon: "📋",
  },
  {
    title: "See where you stand",
    body: "A status timeline for each application, plus your response rate and weekly activity at a glance.",
    icon: "📈",
  },
  {
    title: "Tailored cover letters",
    body: "Paste a job description and get a draft grounded in your own resume. You review and edit every word.",
    icon: "✍️",
  },
];

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
            JT
          </span>
          Job Tracker
        </Link>
        <Link href="/login" className="text-sm font-medium text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100">
          Sign in
        </Link>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        <section className="py-16 sm:py-24">
          <Suspense fallback={null}>
            <DeletedNotice searchParams={searchParams} />
          </Suspense>
          <p className="text-sm font-medium text-brand-700 dark:text-brand-100">Your job search, organized</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50">
            Stop losing track of where you applied.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
            Track every application from saved to offer, follow up at the right time, and write better cover letters faster.
          </p>
          <div className="mt-8">
            <Suspense fallback={<div className="h-11 w-56 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />}>
              <HeroActions />
            </Suspense>
          </div>
        </section>

        <section aria-labelledby="features-title" className="pb-20">
          <h2 id="features-title" className="sr-only">
            Features
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div aria-hidden="true" className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-lg dark:bg-brand-950">
                  {feature.icon}
                </div>
                <h3 className="mt-4 font-semibold text-zinc-900 dark:text-zinc-100">{feature.title}</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{feature.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-zinc-500 sm:px-6 dark:text-zinc-400">
          <p>Job Tracker · your data stays yours</p>
          <nav aria-label="Footer" className="flex gap-4">
            <Link href="/privacy" className="hover:text-zinc-800 dark:hover:text-zinc-200">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
