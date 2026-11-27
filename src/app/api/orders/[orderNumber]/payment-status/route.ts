import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import { hasOrderAccess, orderAccessCookieName } from "@/lib/order-access";
import { hasOrderLookupAccess, ORDER_LOOKUP_COOKIE } from "@/lib/order-lookup-access";
import Stripe from "stripe";
import { confirmStripePayment } from "@/lib/payments/stripe-confirmation";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: RouteContext<"/api/orders/[orderNumber]/payment-status">,
) {
  const { orderNumber } = await context.params;
  if (!/^EYC-[A-Z0-9]+$/.test(orderNumber)) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  let order = await db.getOrderByNumber(orderNumber);
  const cookieStore = await cookies();
  const token = cookieStore.get(orderAccessCookieName(orderNumber))?.value;
  const lookupToken = cookieStore.get(ORDER_LOOKUP_COOKIE)?.value;
  if (
    !hasOrderAccess(order, token, await isAdminAuthed()) &&
    !(order && hasOrderLookupAccess(order, lookupToken))
  ) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const verifyWithStripe = new URL(request.url).searchParams.get("verifyStripe") === "1";
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (
    verifyWithStripe &&
    order.paymentMethod === "stripe" &&
    order.paymentStatus !== "paid" &&
    order.paymentProviderOrderId?.startsWith("cs_") &&
    secretKey
  ) {
    try {
      const stripe = new Stripe(secretKey, { apiVersion: "2026-11-18.endive" });
      const session = await stripe.checkout.sessions.retrieve(order.paymentProviderOrderId);
      const sessionOrderNumber = session.metadata?.orderNumber ?? session.client_reference_id;
      if (
        sessionOrderNumber === orderNumber &&
        session.payment_status === "paid" &&
        session.amount_total !== null &&
        session.currency
      ) {
        await confirmStripePayment({
          orderNumber,
          amountPaidCents: session.amount_total,
          currency: session.currency,
          paymentReference: session.payment_intent?.toString() ?? session.id,
          paymentDate: new Date(),
        });
        order = await db.getOrderByNumber(orderNumber) ?? order;
      }
    } catch (error) {
      console.error(
        "Stripe payment status verification failed:",
        error instanceof Error ? error.name : "Unknown error",
      );
    }
  }

  return NextResponse.json({
    paymentStatus: order.paymentStatus,
    status: order.status,
    amountCents: order.totalCents,
    currency: order.currency,
    reference: order.orderNumber,
  }, { headers: { "Cache-Control": "no-store" } });
}
