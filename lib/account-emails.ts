import { after } from "next/server";
import { sendEmail, type EmailMessage } from "@/lib/email";
import { reportError } from "@/lib/errors";

/**
 * Builds and sends an email after the response has gone out.
 *
 * Used wherever the response must not reveal whether an account exists (sign-up, forgot
 * password): the work that differs between "exists" and "doesn't exist", including the
 * database lookups and the SMTP round trip, happens after the user already has their answer.
 * `build` returns null when nothing should be sent.
 */
export function sendEmailAfterResponse(label: string, build: () => Promise<EmailMessage | null>): void {
  after(async () => {
    try {
      const message = await build();
      if (message) await sendEmail(message);
    } catch (error) {
      // Never log the address or the link: the link is a live credential.
      reportError(error, { action: label });
    }
  });
}

export function providerLabel(provider: string): string {
  if (provider === "google") return "Google";
  if (provider === "github") return "GitHub";
  return provider;
}
