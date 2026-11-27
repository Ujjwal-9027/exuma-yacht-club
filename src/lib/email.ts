/**
 * EMAIL PROVIDER ABSTRACTION
 * ────────────────────────────────────────────────────────────────────────
 * Providers: SMTP via Nodemailer or Resend via REST API.
 * Configure with env vars (see .env.example):
 *   EMAIL_PROVIDER   — "smtp" or "resend"
 *   SMTP_HOST / SMTP_PORT / SMTP_SECURE
 *   SMTP_USER / SMTP_PASSWORD
 *   RESEND_API_KEY   — server-side secret
 *   Notification recipients are configured in admin site settings.
 *   EMAIL_FROM       — verified sender (e.g. "Exuma Yacht Club <orders@yourdomain.com>")
 *
 * If any are missing, every send() logs a warning and resolves without
 * doing anything — the site never crashes because email isn't configured.
 */

import nodemailer from "nodemailer";
export { escapeHtml } from "@/lib/escape-html";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

export interface EmailProvider {
  id: string;
  configured: boolean;
  send(message: EmailMessage): Promise<void>;
}

const resendProvider: EmailProvider = {
  id: "resend",
  get configured() {
    return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  },
  async send(message) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        reply_to: message.replyTo,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Resend send failed (${res.status}): ${detail.slice(0, 200)}`);
    }
  },
};

const smtpProvider: EmailProvider = {
  id: "smtp",
  get configured() {
    const host = process.env.SMTP_HOST ?? "";
    return Boolean(
      host &&
        !host.includes("example.com") &&
        process.env.SMTP_PORT &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASSWORD &&
        process.env.EMAIL_FROM,
    );
  },
  async send(message) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    });
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      replyTo: message.replyTo,
    });
  },
};

export function getEmailProvider(): EmailProvider {
  return process.env.EMAIL_PROVIDER?.toLowerCase() === "smtp"
    ? smtpProvider
    : resendProvider;
}

let warned = false;

function emailDeliveryEnabled(): boolean {
  if (process.env.VERCEL_ENV === "preview") return false;
  if (process.env.NODE_ENV === "production") {
    return process.env.EMAIL_DELIVERY_ENABLED === "true";
  }
  return process.env.ALLOW_NONPRODUCTION_EMAILS === "true";
}

async function sendWithRetry(provider: EmailProvider, message: EmailMessage): Promise<boolean> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await provider.send(message);
      return true;
    } catch (error) {
      console.error(
        `[email] ${provider.id} attempt ${attempt} failed (${error instanceof Error ? error.name : "Unknown error"}).`,
      );
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 250));
    }
  }
  return false;
}

/** Fire-and-log email send. Never throws — notifications must not break requests. */
export async function sendNotification(message: EmailMessage): Promise<boolean> {
  if (!emailDeliveryEnabled()) {
    console.info("[email] external email delivery is disabled outside production.");
    return false;
  }

  const provider = getEmailProvider();
  const target = message.to;
  if (!provider.configured || !target) {
    if (!warned) {
      console.warn(
        "Email provider, sender, or notification recipient is not configured; notification was skipped.",
      );
      warned = true;
    }
    return false;
  }
  return sendWithRetry(provider, { ...message, to: target });
}

/** Customer-facing transactional email (order confirmations). Never throws. */
export async function sendCustomerEmail(message: EmailMessage): Promise<boolean> {
  if (!emailDeliveryEnabled()) {
    console.info("[email] external email delivery is disabled outside production.");
    return false;
  }

  const provider = getEmailProvider();
  if (!provider.configured) {
    if (!warned) {
      console.warn("[email] provider not configured — customer emails are skipped.");
      warned = true;
    }
    return false;
  }
  return sendWithRetry(provider, message);
}
