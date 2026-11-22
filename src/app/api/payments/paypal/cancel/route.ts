import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import { hasOrderAccess, orderAccessCookieName } from "@/lib/order-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const orderNumber = new URL(request.url).searchParams.get("orderNumber") ?? "";
  if (!/^EYC-[A-Z0-9]+$/.test(orderNumber)) {
    return NextResponse.json({ error: "Invalid PayPal return details." }, { status: 400 });
  }

  const order = await db.getOrderByNumber(orderNumber);
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(orderAccessCookieName(orderNumber))?.value;
  if (!hasOrderAccess(order, accessToken, await isAdminAuthed())) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.paymentMethod !== "paypal") {
    return NextResponse.json({ error: "This order is not a PayPal order." }, { status: 400 });
  }
  if (order.paymentStatus === "paid") {
    const paidUrl = new URL(`/order/${encodeURIComponent(orderNumber)}`, request.url);
    paidUrl.searchParams.set("payment", "success");
    return NextResponse.redirect(paidUrl, 303);
  }
  if (order.paymentStatus === "pending") {
    await db.markOrderPaymentFailed(orderNumber, { paymentMethod: "paypal" });
  }

  const returnUrl = new URL(`/order/${encodeURIComponent(orderNumber)}`, request.url);
  returnUrl.searchParams.set("payment", "cancelled");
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
  if (
    typeof orderNumber !== "string" ||
    !/^EYC-[A-Z0-9]+$/.test(orderNumber) ||
    typeof paypalOrderId !== "string" ||
    !/^[A-Z0-9]+$/.test(paypalOrderId)
  ) {
    return NextResponse.json({ ok: false, error: "Invalid PayPal order details." }, { status: 400 });
  }

  const order = await db.getOrderByNumber(orderNumber);
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(orderAccessCookieName(orderNumber))?.value;
  if (!hasOrderAccess(order, accessToken, await isAdminAuthed())) {
    return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });
  }
  if (order.paymentMethod !== "paypal" || order.paymentProviderOrderId !== paypalOrderId) {
    return NextResponse.json(
      { ok: false, error: "PayPal order does not match this order." },
      { status: 400 },
    );
  }
  if (order.paymentStatus === "pending") {
    await db.markOrderPaymentFailed(orderNumber, { paymentMethod: "paypal" });
  } else if (order.paymentStatus !== "failed") {
    return NextResponse.json(
      { ok: false, error: "This order is no longer awaiting payment." },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
