import { Suspense } from "react";
import Link from "next/link";
import { auth } from "@/auth";
import { logoutUser } from "@/lib/auth-actions";
import { prisma } from "@/lib/prisma";
import { NavLinks, StaticNavLinks } from "./nav-links";
import { VerifyEmailBanner } from "./verify-email-banner";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

async function UserMenu() {
  const session = await auth();
  const name = session?.user?.name ?? session?.user?.email ?? "Account";
  return (
    <details className="relative">
      <summary
        aria-label={`Account menu for ${name}`}
        className="flex cursor-pointer list-none items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-100">
          {initials(name) || "?"}
        </span>
        <span className="hidden max-w-40 truncate text-sm text-zinc-700 sm:inline dark:text-zinc-300">{name}</span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
        <p className="truncate px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">{session?.user?.email}</p>
        <Link href="/settings" className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">
          Settings
        </Link>
        <form action={logoutUser}>
          <button type="submit" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}

async function EmailBanner() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true, emailVerified: true } });
  if (!user || user.emailVerified) return null;
  return <VerifyEmailBanner email={user.email} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow dark:focus:bg-zinc-900">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link href="/dashboard" className="flex shrink-0 items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                JT
              </span>
              <span className="hidden sm:inline">Job Tracker</span>
            </Link>
            <Suspense fallback={<StaticNavLinks />}>
              <NavLinks />
            </Suspense>
          </div>
          <Suspense fallback={<div className="size-8 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-800" />}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <Suspense fallback={null}>
        <EmailBanner />
      </Suspense>
      <main id="main" className="flex-1">
        {children}
      </main>
    </div>
  );
}
