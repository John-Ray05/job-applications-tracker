import Link from "next/link";

/** Centered card used by the signed-out account pages (password reset, email confirmation). */
export function AuthCard({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6">
          <Link href="/" className="text-xs font-medium uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300">
            Job Application Tracker
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">{title}</h1>
          {description && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

export const authLinkClass = "font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-700 dark:text-zinc-100";
