import nodemailer, { type Transporter } from "nodemailer";

export type EmailMessage = { to: string; subject: string; text: string; html: string };
export type EmailTransportKind = "smtp" | "console" | "disabled";

/**
 * smtp:     SMTP_USER and SMTP_PASSWORD are set (Gmail by default; see .env.example).
 * console:  development without SMTP, or EMAIL_TRANSPORT=console (e2e tests). Emails are
 *           printed to the server log instead of sent. Never use in real production.
 * disabled: production without SMTP. Sending throws, and env validation refuses to start.
 */
export function emailTransportKind(env: Record<string, string | undefined> = process.env): EmailTransportKind {
  if (env.EMAIL_TRANSPORT === "console") return "console";
  if (env.SMTP_USER && env.SMTP_PASSWORD) return "smtp";
  return env.NODE_ENV === "production" ? "disabled" : "console";
}

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      // Fail fast instead of hanging a request when the mail server is unreachable.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }
  return transporter;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const kind = emailTransportKind();

  if (kind === "console") {
    console.info(
      JSON.stringify({ level: "info", msg: "Email not sent (console transport)", to: message.to, subject: message.subject, text: message.text })
    );
    return;
  }
  if (kind === "disabled") {
    throw new Error("Email is not configured. Set SMTP_USER and SMTP_PASSWORD.");
  }

  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}
