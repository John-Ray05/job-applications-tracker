import Link from "next/link";
import { enabledOAuthProviders } from "@/auth";
import { OAuthButtons } from "@/app/components/oauth-buttons";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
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
            Create your account
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Start organizing your job search in seconds.
          </p>
        </div>

        <div className="space-y-5">
          <RegisterForm />
          <OAuthButtons
            googleEnabled={enabledOAuthProviders.google}
            githubEnabled={enabledOAuthProviders.github}
          />
        </div>
      </div>
    </div>
  );
}
