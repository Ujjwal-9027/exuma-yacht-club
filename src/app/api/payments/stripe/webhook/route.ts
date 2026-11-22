import Stripe from "stripe";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { notifyNewOrder, sendOrderConfirmationToCustomer } from "@/lib/notifications";

export const runtime = "nodejs";

function stripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not configured.");
  return new Stripe(secretKey);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = stripeClient().webhooks.constructEvent(rawBody, signature, secret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
      if (!orderNumber) return NextResponse.json({ error: "Missing order reference." }, { status: 400 });

      const order = await db.getOrderByNumber(orderNumber);
      if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
      if (session.payment_status !== "paid") {
        await db.markOrderPaymentFailed(orderNumber, { paymentReference: session.payment_intent?.toString() ?? session.id });
        return NextResponse.json({ received: true });
      }

      const amountPaidCents = session.amount_total ?? 0;
      const currency = (session.currency ?? order.currency).toLowerCase();
      if (amountPaidCents !== order.totalCents || currency !== order.currency.toLowerCase()) {
        console.error("Stripe amount mismatch:", { orderNumber, expected: order.totalCents, received: amountPaidCents });
        return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
      }

      const paidOrder = await db.markOrderPaid(orderNumber, {
        paymentReference: session.payment_intent?.toString() ?? session.id,
        amountPaidCents,
        paymentDate: new Date(event.created * 1000),
      });
      if (!paidOrder) return NextResponse.json({ error: "Order not found." }, { status: 404 });

      if (await db.claimCustomerConfirmation(orderNumber)) {
        const sent = await sendOrderConfirmationToCustomer(paidOrder);
        if (sent) {
          await db.completeCustomerConfirmation(orderNumber);
          await db.addOrderActivity({
            id: randomUUID(),
            orderId: paidOrder.id,
            orderNumber,
            kind: "confirmation_email_sent",
            description: "Order confirmation email sent.",
            actor: "System",
          });
        } else {
          await db.releaseCustomerConfirmation(orderNumber);
          await db.addOrderActivity({
            id: randomUUID(),
            orderId: paidOrder.id,
            orderNumber,
            kind: "confirmation_email_failed",
            description: "Order confirmation email could not be sent.",
            actor: "System",
          });
        }
      }
      if (await db.claimAdminNotification(orderNumber)) {
        const sent = await notifyNewOrder(paidOrder);
        if (sent) await db.completeAdminNotification(orderNumber);
        else await db.releaseAdminNotification(orderNumber);
      }
    }

    if (event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
      if (orderNumber) await db.markOrderPaymentFailed(orderNumber, { paymentReference: session.id });
    }

    if (event.type === "payment_intent.payment_failed") {
      const intent = event.data.object as Stripe.PaymentIntent;
      const orderNumber = intent.metadata?.orderNumber;
      if (orderNumber) await db.markOrderPaymentFailed(orderNumber, { paymentReference: intent.id });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
