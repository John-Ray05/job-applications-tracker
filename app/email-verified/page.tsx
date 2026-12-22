import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthCard } from "@/app/components/auth-card";
import { Alert, Skeleton, buttonClass } from "@/app/components/ui";

export const metadata: Metadata = { title: "Email confirmation · Job Application Tracker" };

type SearchParams = Promise<{ status?: string | string[] }>;

async function Result({ searchParams }: { searchParams: SearchParams }) {
  const { status } = await searchParams;

  if (status === "verified" || status === "already") {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          {status === "verified" ? "Your email is confirmed. AI cover letters are now available." : "Your email was already confirmed."}
        </Alert>
        <Link href="/dashboard" className={buttonClass("primary", "md", "w-full")}>
          Go to your applications
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Alert>
        {status === "error"
          ? "Something went wrong while confirming your email. Please try the link again in a moment."
          : "This link has expired or was already used. Confirmation links work for 24 hours, and only the newest one works."}
      </Alert>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Sign in, then use the banner at the top of the page to get a new link.</p>
      <Link href="/dashboard" className={buttonClass("primary", "md", "w-full")}>
        Continue
      </Link>
    </div>
  );
}

export default function EmailVerifiedPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard title="Email confirmation">
      <Suspense fallback={<Skeleton className="h-28" />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
