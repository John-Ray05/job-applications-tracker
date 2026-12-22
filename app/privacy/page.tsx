import Link from "next/link";
import { aiInputsMayBeUsedByProvider } from "@/lib/ai-disclosure";

export const metadata = { title: "Privacy · Job Tracker" };

/**
 * Plain-language summary of what the app actually does with data. This is a factual
 * starting point, not legal advice: have it reviewed before a public launch.
 */
export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6">
      <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200">
        ← Job Tracker
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">How we handle your data</h1>
      <div className="mt-6 space-y-6 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
        <section>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">What we store</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Your name, email address, and a hashed password (or the Google/GitHub account you sign in with).</li>
            <li>The applications you add: company, role, status history, dates, links, salary, and notes.</li>
            <li>If you import a resume, the text extracted from it. The original file is not kept.</li>
            <li>Job descriptions you paste and cover letter drafts.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">AI cover letters</h2>
          <p className="mt-2">
            Only if you allow it, your resume text and the job description you paste are sent to Google&apos;s Gemini API to draft a letter. You
            can turn this off at any time in Settings, after which nothing is sent.
          </p>
          {aiInputsMayBeUsedByProvider() && (
            <p className="mt-2">
              The app currently uses Gemini&apos;s free tier. Under Google&apos;s terms for that tier, Google may use the content sent to improve its
              products, and human reviewers may read it. Don&apos;t allow AI drafting if your resume contains anything you wouldn&apos;t want Google to see.
            </p>
          )}
        </section>
        <section>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Emails we send</h2>
          <p className="mt-2">
            Only account emails: confirming your address, password reset links, and security notices such as &ldquo;your password was changed.&rdquo; No
            marketing. Reset and confirmation links expire and work once.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Your controls</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Download all of your data as a file from Settings.</li>
            <li>Delete your stored resume, or your whole account and everything in it, from Settings.</li>
            <li>Deleted applications stay in the trash for 30 days and are then removed permanently.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Security</h2>
          <p className="mt-2">
            Passwords are hashed with bcrypt and checked against known breached passwords using a privacy-preserving lookup that never sends the
            password itself. Sessions expire after 7 days, and you can sign out of every device from Settings.
          </p>
        </section>
      </div>
    </main>
  );
}
