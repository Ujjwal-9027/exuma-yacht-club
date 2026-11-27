import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import { hasOrderAccess, orderAccessCookieName } from "@/lib/order-access";
import { notifyNewOrder, sendOrderConfirmationToCustomer } from "@/lib/notifications";
import { capturePayPalOrder, paypalAmountToCents } from "@/lib/payments/paypal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CaptureResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

async function capturePayment(
  orderNumber: string,
  paypalOrderId: string,
): Promise<CaptureResult> {
  if (!/^EYC-[A-Z0-9]+$/.test(orderNumber) || !/^[A-Z0-9]+$/.test(paypalOrderId)) {
    return { ok: false, status: 400, error: "Invalid PayPal order details." };
  }

  const order = await db.getOrderByNumber(orderNumber);
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(orderAccessCookieName(orderNumber))?.value;
  if (!hasOrderAccess(order, accessToken, await isAdminAuthed())) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (order.paymentMethod !== "paypal" || order.paymentProviderOrderId !== paypalOrderId) {
    return { ok: false, status: 400, error: "PayPal order does not match this order." };
  }
  if (order.paymentStatus === "paid") return { ok: true };
  if (order.paymentStatus !== "pending") {
    return { ok: false, status: 409, error: "This order is no longer awaiting payment." };
  }

  const captureResult = await capturePayPalOrder(paypalOrderId, orderNumber);
  const capture = captureResult.purchase_units?.[0]?.payments?.captures?.[0];
  const amountPaidCents = paypalAmountToCents(capture?.amount?.value);
  if (
    captureResult.status !== "COMPLETED" ||
    capture?.status !== "COMPLETED" ||
    !capture.id ||
    amountPaidCents !== order.totalCents ||
    capture.amount?.currency_code?.toLowerCase() !== order.currency.toLowerCase()
  ) {
    console.error("PayPal capture did not match the saved order.");
    return { ok: false, status: 402, error: "PayPal payment could not be verified." };
  }

  const paidOrder = await db.markOrderPaid(orderNumber, {
    paymentMethod: "paypal",
    paymentReference: capture.id,
    amountPaidCents,
    paymentDate: new Date(),
  });
  if (!paidOrder || paidOrder.paymentStatus !== "paid") {
    return { ok: false, status: 409, error: "PayPal payment could not be recorded." };
  }

  try {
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
  } catch (error) {
    console.error(
      "PayPal order notification processing failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
  }

  return { ok: true };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderNumber = url.searchParams.get("orderNumber") ?? "";
  const paypalOrderId =
    url.searchParams.get("token") ??
    (await db.getOrderByNumber(orderNumber))?.paymentProviderOrderId ??
    "";
  let result: CaptureResult;
  try {
    result = await capturePayment(orderNumber, paypalOrderId);
  } catch (error) {
    console.error(
      "PayPal capture failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    result = { ok: false, status: 502, error: "PayPal payment could not be confirmed." };
  }

  if (!result.ok && result.status === 400) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const returnUrl = new URL(`/order/${encodeURIComponent(orderNumber)}`, request.url);
  returnUrl.searchParams.set("payment", result.ok ? "success" : "failed");
  return NextResponse.redirect(returnUrl, 303);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }
  const { orderNumber, paypalOrderId } = body as {
    orderNumber?: unknown;
    paypalOrderId?: unknown;
  };
  if (typeof orderNumber !== "string" || typeof paypalOrderId !== "string") {
    return NextResponse.json({ ok: false, error: "Invalid PayPal order details." }, { status: 400 });
  }

  try {
    const result = await capturePayment(orderNumber, paypalOrderId);
    return result.ok
      ? NextResponse.json({ ok: true, orderNumber })
      : NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  } catch (error) {
    console.error(
      "PayPal capture failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json(
      { ok: false, error: "PayPal payment could not be confirmed." },
      { status: 502 },
    );
  }
}
