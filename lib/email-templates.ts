import type { EmailMessage } from "@/lib/email";

const APP_NAME = "Job Application Tracker";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Template = { subject: string; greeting: string; paragraphs: string[]; action?: { label: string; url: string }; footer: string };

function render(to: string, template: Template): EmailMessage {
  const { subject, greeting, paragraphs, action, footer } = template;

  const text = [greeting, "", ...paragraphs.flatMap((p) => [p, ""]), ...(action ? [`${action.label}: ${action.url}`, ""] : []), footer, "", `— ${APP_NAME}`].join(
    "\n"
  );

  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#4f46e5;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:600">${escapeHtml(action.label)}</a></p>
<p style="color:#52525b;font-size:13px">Or copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(action.url)}</span></p>`
    : "";

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
<p style="font-size:13px;font-weight:600;color:#4f46e5;margin:0 0 16px">${APP_NAME}</p>
<p>${escapeHtml(greeting)}</p>
${paragraphs.map((p) => `<p style="line-height:1.5">${escapeHtml(p)}</p>`).join("\n")}
${button}
<p style="color:#71717a;font-size:13px;line-height:1.5;margin-top:24px">${escapeHtml(footer)}</p>
</div></body></html>`;

  return { to, subject, text, html };
}

function greet(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0];
  return first ? `Hi ${first},` : "Hi,";
}

export function verifyEmailMessage(to: string, name: string | null, url: string): EmailMessage {
  return render(to, {
    subject: `Confirm your email for ${APP_NAME}`,
    greeting: greet(name),
    paragraphs: ["Confirm your email address to finish setting up your account. The link works for 24 hours."],
    action: { label: "Confirm email", url },
    footer: "If you didn't create an account, you can ignore this email.",
  });
}

export function passwordResetMessage(to: string, name: string | null, url: string): EmailMessage {
  return render(to, {
    subject: `Reset your ${APP_NAME} password`,
    greeting: greet(name),
    paragraphs: ["We received a request to reset your password. The link works for 30 minutes and can be used once."],
    action: { label: "Choose a new password", url },
    footer: "If you didn't ask to reset your password, you can ignore this email. Your password won't change.",
  });
}

export function oauthOnlyResetMessage(to: string, name: string | null, providers: string[], loginUrl: string): EmailMessage {
  const via = providers.length ? providers.join(" or ") : "Google or GitHub";
  return render(to, {
    subject: `How to sign in to ${APP_NAME}`,
    greeting: greet(name),
    paragraphs: [`We received a request to reset your password, but your account doesn't use one. You sign in with ${via}.`],
    action: { label: "Go to sign in", url: loginUrl },
    footer: "If you didn't make this request, you can ignore this email.",
  });
}

export function accountExistsMessage(to: string, name: string | null, loginUrl: string, resetUrl: string): EmailMessage {
  return render(to, {
    subject: `Someone tried to sign up with your email`,
    greeting: greet(name),
    paragraphs: [
      "Someone, possibly you, tried to create a new account with this email address. You already have an account, so nothing was changed.",
      `If you've forgotten your password, you can reset it here: ${resetUrl}`,
    ],
    action: { label: "Sign in", url: loginUrl },
    footer: "If this wasn't you, you can ignore this email.",
  });
}

export function passwordChangedMessage(to: string, name: string | null, resetUrl: string): EmailMessage {
  return render(to, {
    subject: `Your ${APP_NAME} password was changed`,
    greeting: greet(name),
    paragraphs: ["Your password was just changed, and every device was signed out."],
    footer: `If this wasn't you, reset your password right away: ${resetUrl}`,
  });
}
