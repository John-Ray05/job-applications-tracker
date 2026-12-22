import { Suspense } from "react";
import Link from "next/link";
import { enabledOAuthProviders } from "@/auth";
import { OAuthButtons } from "@/app/components/oauth-buttons";
import { sanitizeCallbackUrl } from "@/lib/safe-redirect";
import { LoginForm } from "./login-form";

const NOTICES: Record<string, string> = {
  "password-changed": "Your password was changed. Sign in with your new password.",
  "password-reset": "Your password was reset and every device was signed out. Sign in with your new password.",
};

type LoginPageProps = {
  searchParams: Promise<{ callbackUrl?: string; error?: string; notice?: string }>;
};

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(params.callbackUrl);
  const notice = params.notice && Object.hasOwn(NOTICES, params.notice) ? NOTICES[params.notice] : undefined;

  return (
    <div className="space-y-5">
      {notice && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          {notice}
        </p>
      )}
      <LoginForm callbackUrl={callbackUrl} oauthError={params.error} />
      <OAuthButtons
        googleEnabled={enabledOAuthProviders.google}
        githubEnabled={enabledOAuthProviders.github}
        callbackUrl={callbackUrl}
      />
    </div>
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6">
          <Link
            href="/"
            className="text-xs font-medium uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
          >
            Job Application Tracker
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Manage your applications, interviews, and offers.
          </p>
        </div>

        <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
