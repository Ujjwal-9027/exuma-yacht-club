import type { Inquiry } from "@/db/schema";
import { escapeHtml } from "@/lib/escape-html";
import { EMAIL_RE } from "@/lib/server-utils";
import { site } from "@/lib/site";

type InformationRow = {
  label: string;
  value: string;
};

const TYPE_LABELS: Record<string, string> = {
  dockage: "Dockage request",
  stay: "Stay inquiry",
  dining: "Dining inquiry",
  fuel: "Fuel inquiry",
  general: "Contact message",
};

const SUBJECT_LABELS: Record<string, string> = {
  dockage: "New Marina Enquiry",
  stay: "New Room Booking Enquiry",
  dining: "New Restaurant Enquiry",
  fuel: "New Fuel Enquiry",
  general: "New Contact Message",
};

function EmailHeader(): string {
  return `
    <tr>
      <td align="center" bgcolor="#09283A" style="padding:34px 26px 32px;border-bottom:3px solid #D9B77D;background-color:#09283A;">
        <p style="margin:0;color:#D9B77D;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;letter-spacing:3px;line-height:18px;">EXUMA YACHT CLUB</p>
        <h1 style="margin:17px 0 0;color:#FFFFFF;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:normal;line-height:36px;">New Guest Enquiry</h1>
        <p style="margin:12px 0 0;color:#F6F3ED;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;">A new message has been received through your website.</p>
      </td>
    </tr>`;
}

function EmailInformationCard(rows: InformationRow[]): string {
  const content = rows
    .map(
      ({ label, value }) => `
        <tr>
          <td width="34%" valign="top" style="padding:11px 12px 11px 0;border-bottom:1px solid #EEE9DF;color:#6D7475;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;">${escapeHtml(label)}</td>
          <td valign="top" style="padding:11px 0;border-bottom:1px solid #EEE9DF;color:#172F3A;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;word-break:break-word;">${escapeHtml(value)}</td>
        </tr>`,
    )
    .join("");

  return `
    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;border:1px solid #E8E1D5;border-radius:8px;border-collapse:separate;background-color:#FFFFFF;">
      <tr>
        <td style="padding:18px 20px 4px;">
          <p style="margin:0;color:#987743;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.8px;line-height:16px;text-transform:uppercase;">Guest information</p>
        </td>
      </tr>
      <tr>
        <td style="padding:4px 20px 17px;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${content}</table>
        </td>
      </tr>
    </table>`;
}

function EmailMessageSection(message: string | null): string {
  const content = message
    ? escapeHtml(message).replace(/\r\n|\r|\n/g, "<br>")
    : "No written message was included.";

  return `
    <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;margin-top:18px;border-collapse:separate;">
      <tr>
        <td style="padding:0 0 9px;color:#987743;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.8px;line-height:16px;text-transform:uppercase;">Guest message</td>
      </tr>
      <tr>
        <td bgcolor="#F6F3ED" style="padding:20px;border-left:3px solid #D9B77D;border-radius:6px;background-color:#F6F3ED;color:#273A40;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:23px;overflow-wrap:anywhere;word-break:break-word;">${content}</td>
      </tr>
    </table>`;
}

function EmailActionButton(href: string): string {
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin:24px auto 0;border-collapse:separate;">
      <tr>
        <td align="center" bgcolor="#09283A" style="border:1px solid #09283A;border-radius:5px;background-color:#09283A;">
          <a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 28px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1px;line-height:18px;text-decoration:none;text-transform:uppercase;">Reply to Guest</a>
        </td>
      </tr>
    </table>`;
}

function EmailFooter(): string {
  return `
    <tr>
      <td align="center" bgcolor="#F6F3ED" style="padding:22px 24px 25px;border-top:1px solid #E8E1D5;background-color:#F6F3ED;">
        <p style="margin:0;color:#172F3A;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:22px;">Exuma Yacht Club</p>
        <p style="margin:5px 0 0;color:#73797A;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;">Website Enquiry Notification</p>
        <p style="margin:10px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;"><a href="${escapeHtml(site.url)}" style="color:#536B72;text-decoration:underline;">exumayachtclub.net</a></p>
      </td>
    </tr>`;
}

function submittedAtLabel(value: Date): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return null;
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

function safeSubjectName(value: string): string {
  return value.replace(/[\r\n\x00-\x1f\x7f]+/g, " ").trim().slice(0, 120);
}

export function buildInquiryNotificationEmail(inquiry: Inquiry): {
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
} {
  const typeLabel = TYPE_LABELS[inquiry.type] ?? "Guest enquiry";
  const subjectLabel = SUBJECT_LABELS[inquiry.type] ?? "New Guest Enquiry";
  const subjectName = safeSubjectName(inquiry.fullName);
  const replyTo = EMAIL_RE.test(inquiry.email) ? inquiry.email : undefined;
  const submittedAt = submittedAtLabel(inquiry.createdAt);
  const rows: InformationRow[] = [
    { label: "Guest name", value: inquiry.fullName },
    { label: "Email address", value: inquiry.email },
    ...(inquiry.phone ? [{ label: "Phone number", value: inquiry.phone }] : []),
    { label: "Enquiry type", value: typeLabel },
    ...(submittedAt ? [{ label: "Submitted", value: submittedAt }] : []),
  ];
  const additionalRows: InformationRow[] = [
    { label: "Vessel", value: inquiry.vesselName ?? "" },
    { label: "Length overall", value: inquiry.vesselLength ?? "" },
    { label: "Arrival", value: inquiry.arrivalDate ?? "" },
    { label: "Departure", value: inquiry.departureDate ?? "" },
    { label: "Preferred time", value: inquiry.timeOfDay ?? "" },
    { label: "Party size", value: inquiry.partySize ?? "" },
    { label: "Services requested", value: inquiry.serviceRequirements ?? "" },
  ].filter((row) => row.value);
  const mailto = replyTo
    ? `mailto:${replyTo.split("@").map(encodeURIComponent).join("@")}`
    : null;
  const detailsText = [...rows, ...additionalRows]
    .map(({ label, value }) => `${label}: ${value}`)
    .join("\n");
  const messageText = inquiry.message || "No written message was included.";
  const text = [
    "EXUMA YACHT CLUB",
    "New Guest Enquiry",
    "A new message has been received through your website.",
    "",
    detailsText,
    "",
    "Guest message:",
    messageText,
    ...(mailto ? ["", `Reply to Guest: ${mailto}`] : []),
    "",
    "Exuma Yacht Club",
    "Website Enquiry Notification",
    site.url,
  ].join("\n");
  const additionalCard = additionalRows.length
    ? `<div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>${EmailInformationCard(additionalRows)}`
    : "";

  return {
    subject: `${subjectLabel} | Exuma Yacht Club${subjectName ? ` — ${subjectName}` : ""}`,
    html: `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <meta name="color-scheme" content="light">
          <meta name="supported-color-schemes" content="light">
          <title>${escapeHtml(subjectLabel)} | Exuma Yacht Club</title>
        </head>
        <body bgcolor="#F6F3ED" style="margin:0;padding:0;background-color:#F6F3ED;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F6F3ED" style="width:100%;background-color:#F6F3ED;border-collapse:collapse;">
            <tr>
              <td align="center" style="padding:24px 12px;">
                <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;border:1px solid #E8E1D5;border-radius:9px;background-color:#FFFFFF;border-collapse:separate;overflow:hidden;">
                  ${EmailHeader()}
                  <tr>
                    <td style="padding:25px 20px 28px;">
                      <p style="margin:0 0 18px;color:#536167;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;">A new guest enquiry is ready for your team.</p>
                      ${EmailInformationCard(rows)}
                      ${additionalCard}
                      ${EmailMessageSection(inquiry.message)}
                      ${mailto ? EmailActionButton(mailto) : ""}
                    </td>
                  </tr>
                  ${EmailFooter()}
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>`,
    text,
    ...(replyTo ? { replyTo } : {}),
  };
}
