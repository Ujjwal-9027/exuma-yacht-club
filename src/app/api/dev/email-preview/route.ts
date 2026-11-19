import { NextResponse } from "next/server";
import type { Order } from "@/db/schema";
import { buildTransactionalOrderEmail } from "@/lib/transactional-email";

export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Email preview is unavailable in production." }, { status: 404 });
  }

  const kind = new URL(request.url).searchParams.get("kind") ?? "customer";
  const mockOrder: Order = {
    id: 1001,
    orderNumber: "EYC-PREVIEW1001",
    customerName: "Alex Morgan",
    email: "alex@example.com",
    phone: "+1 (242) 555-0147",
    shippingAddress: {
      addressLine1: "14 Harbour Drive",
      addressLine2: null,
      city: "George Town",
      region: "Great Exuma",
      postalCode: "EX-29173",
      country: "The Bahamas",
    },
    fulfillment: "ship",
    deliverySpeed: "standard",
    notes: "Please ring before delivery.",
    items: [
      { slug: "eyc-cap", name: "EYC Performance Cap", priceCents: 4500, qty: 1, size: "One Size", color: "Navy" },
      { slug: "eyc-shirt", name: "EYC Harbour Shirt", priceCents: 6000, qty: 2, size: "Large", color: "White" },
    ],
    subtotalCents: 16500,
    discountCents: 1500,
    taxCents: 1200,
    shippingFeeCents: 2500,
    additionalFeeCents: 0,
    amountPaidCents: 18700,
    outstandingBalanceCents: 0,
    totalCents: 18700,
    currency: "USD",
    status: "processing",
    paymentMethod: "stripe",
    paymentStatus: "paid",
    paymentReference: "pi_preview_123456",
    paymentDate: new Date("2026-11-19T14:30:00Z"),
    fulfillmentStatus: "processing",
    createdAt: new Date("2026-11-19T14:25:00Z"),
  };

  if (kind === "admin") {
    const appUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#0D2935"><h1 style="color:#0D2935">New Shop Order ${mockOrder.orderNumber} — Exuma Yacht Club</h1><p><a href="${appUrl}/admin/orders/${mockOrder.id}">View in order dashboard</a></p><h2>Customer</h2><p>${mockOrder.customerName}<br>${mockOrder.email}<br>${mockOrder.phone}</p><h2>Items</h2><ul>${mockOrder.items.map((item) => `<li>${item.name} — ${item.qty} × ${item.size ?? ""} ${item.color ?? ""}</li>`).join("")}</ul><h2>Delivery</h2><p>${mockOrder.fulfillment === "ship" ? `Standard shipping — $25.00<br>14 Harbour Drive, George Town, Great Exuma, The Bahamas` : "Pickup"}</p><p><strong>Paid: $187.00</strong><br>Payment: Paid · Stripe<br>Reference: pi_preview_123456</p></body></html>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const email = buildTransactionalOrderEmail(mockOrder, "pending");
  return new NextResponse(email.html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
