import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { notifyNewOrder, sendOrderConfirmationToCustomer } from "@/lib/notifications";

export async function confirmStripePayment(input: {
  orderNumber: string;
  amountPaidCents: number;
  currency: string;
  paymentReference: string;
  paymentDate: Date;
}) {
  const order = await db.getOrderByNumber(input.orderNumber);
  if (!order || order.paymentMethod !== "stripe") return { status: "not_found" as const };
  if (
    order.totalCents !== input.amountPaidCents ||
    order.currency.toLowerCase() !== input.currency.toLowerCase()
  ) {
    console.error("Stripe amount mismatch:", {
      orderNumber: input.orderNumber,
      expected: order.totalCents,
      received: input.amountPaidCents,
    });
    return { status: "mismatch" as const };
  }

  const paidOrder = await db.markOrderPaid(input.orderNumber, {
    paymentReference: input.paymentReference,
    amountPaidCents: input.amountPaidCents,
    paymentDate: input.paymentDate,
  });
  if (!paidOrder || paidOrder.paymentStatus !== "paid") return { status: "not_found" as const };

  if (await db.claimCustomerConfirmation(input.orderNumber)) {
    const sent = await sendOrderConfirmationToCustomer(paidOrder);
    if (sent) {
      await db.completeCustomerConfirmation(input.orderNumber);
      await db.addOrderActivity({
        id: randomUUID(),
        orderId: paidOrder.id,
        orderNumber: input.orderNumber,
        kind: "confirmation_email_sent",
        description: "Order confirmation email sent.",
        actor: "System",
      });
    } else {
      await db.releaseCustomerConfirmation(input.orderNumber);
      await db.addOrderActivity({
        id: randomUUID(),
        orderId: paidOrder.id,
        orderNumber: input.orderNumber,
        kind: "confirmation_email_failed",
        description: "Order confirmation email could not be sent.",
        actor: "System",
      });
    }
  }
  if (await db.claimAdminNotification(input.orderNumber)) {
    const sent = await notifyNewOrder(paidOrder);
    if (sent) await db.completeAdminNotification(input.orderNumber);
    else await db.releaseAdminNotification(input.orderNumber);
  }

  return { status: "paid" as const, order: paidOrder };
}
