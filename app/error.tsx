"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/app/components/ui";

/** UX-07: friendly fallback for unexpected errors. Details go to the console and server logs, not the page. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
        We couldn&apos;t load this page. Your data is safe. Try again, or come back in a moment.
      </p>
      {error.digest && <p className="mt-2 text-xs text-zinc-500">Reference: {error.digest}</p>}
      <div className="mt-6 flex gap-3">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link href="/dashboard" className={buttonClass("secondary")}>
          Go to applications
        </Link>
      </div>
    </main>
  );
}
