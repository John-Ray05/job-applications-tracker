import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthCard, authLinkClass } from "@/app/components/auth-card";
import { Alert, Skeleton, buttonClass } from "@/app/components/ui";
import { findValidToken } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password · Job Application Tracker",
  // The URL carries a live token: keep it out of search engines and other sites' logs.
  robots: { index: false },
  referrer: "no-referrer",
};

type SearchParams = Promise<{ token?: string | string[] }>;

async function ResetContent({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await searchParams;
  const valid = typeof token === "string" ? await findValidToken(token, "PASSWORD_RESET") : null;
  const user = valid ? await prisma.user.findUnique({ where: { id: valid.userId }, select: { email: true } }) : null;

  if (!valid || !user || typeof token !== "string") {
    return (
      <div className="space-y-4">
        <Alert>This link has expired or was already used. Reset links work once, for 30 minutes.</Alert>
        <Link href="/forgot-password" className={buttonClass("primary", "md", "w-full")}>
          Send a new link
        </Link>
        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          <Link href="/login" className={authLinkClass}>
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return <ResetPasswordForm token={token} email={user.email} />;
}

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard title="Choose a new password" description="After you save it, every device signed in to your account will be signed out.">
      <Suspense fallback={<Skeleton className="h-56" />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
