import { env } from "../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailConfig {
  EMAIL_DRIVER: "log" | "resend";
  RESEND_API_KEY?: string | undefined;
  EMAIL_FROM?: string | undefined;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
}>;

/**
 * Builds the sender for a configuration (mainnet-launch A4). `log` prints the message, for
 * development and tests (env refuses it in production); `resend` makes one POST to Resend's API,
 * with no extra dependency. A failed send throws; the caller decides what the user is told.
 */
export function createEmailSender(config: EmailConfig, fetchImpl: FetchLike = fetch as unknown as FetchLike) {
  return async function send(message: EmailMessage): Promise<void> {
    if (config.EMAIL_DRIVER === "log") {
      console.log(`📧 [email:log] To ${message.to}: ${message.subject}\n${message.text}`);
      return;
    }
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    });
    if (!response.ok) throw new Error(`Email provider answered ${response.status}`);
  };
}

export const sendEmail = createEmailSender(env);

/** HTML-escapes text placed into an email or a page. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** A plain email holding one link, as text and as HTML. */
export function linkEmail(to: string, subject: string, intro: string, link: string, outro: string): EmailMessage {
  return {
    to,
    subject,
    text: `${intro}\n\n${link}\n\n${outro}`,
    html:
      `<p>${escapeHtml(intro)}</p>` +
      `<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>` +
      `<p>${escapeHtml(outro)}</p>`,
  };
}
