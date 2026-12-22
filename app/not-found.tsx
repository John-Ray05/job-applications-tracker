import Link from "next/link";
import { buttonClass } from "@/app/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-semibold text-brand-700 dark:text-brand-100">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
        It may have been moved, deleted, or never existed. If you followed a link to an application, it may be in your trash.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/dashboard" className={buttonClass("primary")}>
          Go to applications
        </Link>
        <Link href="/dashboard?view=trash" className={buttonClass("secondary")}>
          Check the trash
        </Link>
      </div>
    </main>
  );
}
