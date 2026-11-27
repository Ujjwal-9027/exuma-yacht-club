import Stripe from "stripe";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { confirmStripePayment } from "@/lib/payments/stripe-confirmation";

export const runtime = "nodejs";

function stripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not configured.");
  return new Stripe(secretKey, { apiVersion: "2026-11-18.endive" });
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
    console.error(
      "Stripe webhook signature verification failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (
      event.type === "payment_intent.succeeded" ||
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      let orderNumber: string | null | undefined;
      let amountPaidCents: number;
      let currency: string;
      let paymentReference: string;

      if (event.type === "payment_intent.succeeded") {
        const intent = event.data.object as Stripe.PaymentIntent;
        orderNumber = intent.metadata.orderNumber;
        amountPaidCents = intent.amount_received || intent.amount;
        currency = intent.currency.toLowerCase();
        paymentReference = intent.id;
      } else {
        const session = event.data.object as Stripe.Checkout.Session;
        orderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
        amountPaidCents = session.amount_total ?? 0;
        currency = (session.currency ?? "").toLowerCase();
        paymentReference = session.payment_intent?.toString() ?? session.id;
        if (session.payment_status !== "paid") {
          return NextResponse.json({ received: true });
        }
      }
      if (!orderNumber) return NextResponse.json({ error: "Missing order reference." }, { status: 400 });
      const confirmation = await confirmStripePayment({
        orderNumber,
        amountPaidCents,
        currency,
        paymentReference,
        paymentDate: new Date(event.created * 1000),
      });
      if (confirmation.status === "not_found") {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      if (confirmation.status === "mismatch") {
        return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
      }
    }

    if (
      event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
      if (orderNumber) await db.releaseOrderInventoryForPaymentFailure(orderNumber, session.id);
    }

    if (event.type === "payment_intent.payment_failed") {
      const intent = event.data.object as Stripe.PaymentIntent;
      const orderNumber = intent.metadata?.orderNumber;
      if (orderNumber) await db.markOrderPaymentFailed(orderNumber, { paymentReference: intent.id });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(
      "Stripe webhook processing failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
