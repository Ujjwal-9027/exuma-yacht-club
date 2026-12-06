import type { Inquiry, Order } from "@/db/schema";
import { sendCustomerEmail, sendNotification } from "@/lib/email";
import { buildInquiryNotificationEmail } from "@/lib/inquiry-email";
import { getManagedSiteSettings } from "@/lib/managed-site";
import { buildTransactionalOrderEmail } from "@/lib/transactional-email";
import { getAppBaseUrl } from "@/lib/app-url";

export async function notifyNewInquiry(inquiry: Inquiry): Promise<void> {
  const settings = await getManagedSiteSettings();
  const email = buildInquiryNotificationEmail(inquiry);
  await sendNotification({
    to: settings.inquiryNotificationEmail ?? "",
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: email.replyTo,
  });
}

export async function notifyNewOrder(order: Order): Promise<boolean> {
  const settings = await getManagedSiteSettings();
  const email = buildTransactionalOrderEmail(
    order,
    "pending",
    settings.orderStatusEmailTemplates,
    `${getAppBaseUrl()}/admin/orders/${order.id}`,
  );
  return sendNotification({
    to: settings.orderNotificationEmail ?? "",
    subject: email.subject,
    html: email.html,
    text: email.text,
    replyTo: order.email,
  });
}

/** Branded customer confirmation email, sent after the order is persisted. */
export async function sendOrderConfirmationToCustomer(order: Order): Promise<boolean> {
  const settings = await getManagedSiteSettings();
  const email = buildTransactionalOrderEmail(order, "pending", settings.orderStatusEmailTemplates);
  return sendCustomerEmail({ to: order.email, subject: email.subject, html: email.html, text: email.text });
}

export async function sendOrderCancellationToCustomer(order: Order, reason: string): Promise<void> {
  const settings = await getManagedSiteSettings();
  const email = buildTransactionalOrderEmail(
    { ...order, cancellationReason: reason },
    "cancelled",
    settings.orderStatusEmailTemplates,
  );
  await sendCustomerEmail({ to: order.email, subject: email.subject, html: email.html, text: email.text });
}

export async function sendOrderStatusUpdateToCustomer(
  order: Order,
  status: string,
): Promise<void> {
  const settings = await getManagedSiteSettings();
  const validStatuses = new Set([
    "pending",
    "processing",
    "ready",
    "shipped",
    "delivered",
    "fulfilled",
    "cancelled",
  ]);
  const emailStatus = validStatuses.has(status) ? status : "processing";
  const email = buildTransactionalOrderEmail(
    order,
    emailStatus as "pending" | "processing" | "ready" | "shipped" | "delivered" | "fulfilled" | "cancelled",
    settings.orderStatusEmailTemplates,
  );
  await sendCustomerEmail({ to: order.email, subject: email.subject, html: email.html, text: email.text });
}
