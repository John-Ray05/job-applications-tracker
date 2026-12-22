import { loginWithOAuth } from "@/lib/auth-actions";

type OAuthButtonsProps = {
  googleEnabled: boolean;
  githubEnabled: boolean;
  callbackUrl?: string;
};

export function OAuthButtons({
  googleEnabled,
  githubEnabled,
  callbackUrl = "/dashboard",
}: OAuthButtonsProps) {
  if (!googleEnabled && !githubEnabled) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
        <span className="mx-3 shrink-0 text-xs uppercase tracking-wider text-zinc-500">
          Or continue with
        </span>
        <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {googleEnabled && (
          <form action={loginWithOAuth}>
            <input type="hidden" name="provider" value="google" />
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <button
              type="submit"
              className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Google
            </button>
          </form>
        )}

        {githubEnabled && (
          <form action={loginWithOAuth}>
            <input type="hidden" name="provider" value="github" />
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <button
              type="submit"
              className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              GitHub
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
