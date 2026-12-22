import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, authLinkClass } from "@/app/components/auth-card";
import { buttonClass } from "@/app/components/ui";

export const metadata: Metadata = { title: "Check your email · Job Application Tracker" };

/** Shown after every sign-up attempt, whether or not the email already had an account (SEC-05). */
export default function CheckEmailPage() {
  return (
    <AuthCard title="Check your email" description="We sent a message to the address you entered.">
      <div className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
        <p>Open it and follow the link to confirm your address. The link works for 24 hours.</p>
        <p>
          You can sign in and start tracking applications now. AI cover letters unlock once your email is confirmed.
        </p>
        <p className="text-zinc-600 dark:text-zinc-400">
          Nothing after a few minutes? Check your spam folder. Once signed in, you can request a new link from the banner at the top of the page.
        </p>
        <Link href="/login" className={buttonClass("primary", "md", "w-full")}>
          Sign in
        </Link>
        <p className="text-center text-zinc-600 dark:text-zinc-400">
          Already have an account and forgot the password?{" "}
          <Link href="/forgot-password" className={authLinkClass}>
            Reset it
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
