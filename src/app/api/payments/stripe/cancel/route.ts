import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import { hasOrderAccess, orderAccessCookieName } from "@/lib/order-access";
import { confirmStripePayment } from "@/lib/payments/stripe-confirmation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let orderNumber: string;
  try {
    const body = (await request.json()) as { orderNumber?: unknown };
    orderNumber = typeof body.orderNumber === "string" ? body.orderNumber : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!/^EYC-[A-Z0-9]+$/.test(orderNumber)) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const order = await db.getOrderByNumber(orderNumber);
  const cookieStore = await cookies();
  const token = cookieStore.get(orderAccessCookieName(orderNumber))?.value;
  if (!hasOrderAccess(order, token, await isAdminAuthed())) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.paymentMethod !== "stripe" || !order.paymentProviderOrderId?.startsWith("cs_")) {
    return NextResponse.json({ paymentStatus: order.paymentStatus }, { headers: { "Cache-Control": "no-store" } });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });

  try {
    const stripe = new Stripe(secretKey, { apiVersion: "2026-11-18.endive" });
    let session = await stripe.checkout.sessions.retrieve(order.paymentProviderOrderId);
    const sessionOrderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
    if (sessionOrderNumber !== orderNumber) {
      return NextResponse.json({ error: "Checkout session does not match this order." }, { status: 409 });
    }

    if (session.payment_status === "paid" && session.amount_total !== null && session.currency) {
      const confirmation = await confirmStripePayment({
        orderNumber,
        amountPaidCents: session.amount_total,
        currency: session.currency,
        paymentReference: session.payment_intent?.toString() ?? session.id,
        paymentDate: new Date(),
      });
      if (confirmation.status === "paid") {
        return NextResponse.json({ paymentStatus: "paid" }, { headers: { "Cache-Control": "no-store" } });
      }
      return NextResponse.json({ error: "Stripe confirmed payment, but order verification needs review." }, { status: 409 });
    }

    if (session.status === "open") {
      session = await stripe.checkout.sessions.expire(session.id);
    }
    if (session.status === "expired" && session.payment_status !== "paid") {
      await db.releaseOrderInventoryForPaymentFailure(orderNumber, session.id);
      return NextResponse.json({ paymentStatus: "failed" }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ paymentStatus: "pending" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(
      "Stripe cancellation could not be finalized:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "We could not yet confirm the Checkout session state." }, { status: 503 });
  }
}
