import type { Order } from "@/db/schema";
import { formatMoney } from "@/lib/format";
import { escapeHtml } from "@/lib/escape-html";
import { site } from "@/lib/site";

export const PAYMENT_REFERENCE_PLACEHOLDER = "Pending provider reference";

export type ReceiptData = {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  email: string;
  phone: string | null;
  fulfillment: string;
  deliverySpeed?: string;
  shippingMethodId?: Order["shippingMethodId"];
  shippingAddress?: Order["shippingAddress"];
  items: Order["items"];
  subtotalCents: number;
  shippingFeeCents: number;
  taxCents: number;
  additionalFeeCents: number;
  totalCents: number;
  currency: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference: string;
  contactPhone: string;
  website: string;
};

export function toReceiptData(order: Order): ReceiptData {
  return {
    orderNumber: order.orderNumber,
    createdAt: order.createdAt.toISOString(),
    customerName: order.customerName,
    email: order.email,
    phone: order.phone,
    fulfillment: order.fulfillment,
    deliverySpeed: order.deliverySpeed,
    shippingMethodId: order.shippingMethodId,
    shippingAddress: order.shippingAddress,
    items: order.items,
    subtotalCents: order.subtotalCents,
    shippingFeeCents: order.shippingFeeCents ?? 0,
    taxCents: order.taxCents ?? 0,
    additionalFeeCents: order.additionalFeeCents ?? 0,
    totalCents: order.totalCents,
    currency: order.currency,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paymentReference:
      order.paymentReference || PAYMENT_REFERENCE_PLACEHOLDER,
    contactPhone: site.phone.label,
    website: site.url,
  };
}

export function paymentLabel(paymentMethod: string, fulfillment: string): string {
  if (paymentMethod === "paypal") return "PayPal";
  if (paymentMethod === "stripe") return "Stripe";
  if (paymentMethod === "demo_card") return "Demo debit card";
  if (paymentMethod === "demo_paypal") return "Demo PayPal";
  if (paymentMethod === "at_pickup") {
    return fulfillment === "ship" ? "Payment to be arranged" : "Pay at pickup";
  }
  return paymentMethod;
}

export function paymentStatusLabel(data: ReceiptData): string {
  const status = data.paymentStatus.toLowerCase();
  if (data.paymentMethod.startsWith("demo_")) return `DEMO PAYMENT - ${status.toUpperCase()}`;
  if (status === "pending") return "PAYMENT PENDING";
  return status.toUpperCase();
}

export function deliveryLabel(data: ReceiptData): string {
  if (data.fulfillment !== "ship") return "Collect at the dock";
  if (data.shippingMethodId === "miami_local") return "Local delivery";
  return `${data.deliverySpeed === "priority" ? "Priority" : "Standard"} delivery`;
}

export function buildReceiptHtml(data: ReceiptData): string {
  const address = data.shippingAddress
    ? [
        data.shippingAddress.addressLine1,
        data.shippingAddress.addressLine2,
        [
          data.shippingAddress.city,
          data.shippingAddress.region,
          data.shippingAddress.postalCode,
        ]
          .filter(Boolean)
          .join(", "),
        data.shippingAddress.country,
      ]
        .filter(Boolean)
        .join("<br>")
    : "Collect at Exuma Yacht Club gift shop";
  const items = data.items
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)}${item.size ? ` · ${escapeHtml(item.size)}` : ""}${item.color ? ` · ${escapeHtml(item.color)}` : ""} × ${item.qty}</td><td>${formatMoney(item.priceCents * item.qty, data.currency)}</td></tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${escapeHtml(data.orderNumber)}</title>
<style>body{font-family:Arial,sans-serif;color:#1e2427;max-width:720px;margin:40px auto;padding:0 24px}h1{color:#0c2733}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:10px 0;border-bottom:1px solid #ddd}td:last-child{text-align:right}dl{display:grid;grid-template-columns:180px 1fr;gap:8px;margin:24px 0}dt{font-weight:bold;color:#96774a}dd{margin:0} .total{font-size:20px;font-weight:bold}</style></head>
<body><h1>Exuma Yacht Club</h1><p>Order receipt</p><dl>
<dt>Order</dt><dd>${escapeHtml(data.orderNumber)}</dd>
<dt>Date</dt><dd>${escapeHtml(new Date(data.createdAt).toLocaleString("en-US"))}</dd>
<dt>Customer</dt><dd>${escapeHtml(data.customerName)}</dd>
<dt>Email</dt><dd>${escapeHtml(data.email)}</dd>
<dt>Phone</dt><dd>${escapeHtml(data.phone ?? "")}</dd>
<dt>Delivery</dt><dd>${escapeHtml(deliveryLabel(data))}</dd>
<dt>Address</dt><dd>${address}</dd>
<dt>Payment</dt><dd>${escapeHtml(paymentLabel(data.paymentMethod, data.fulfillment))} (${escapeHtml(data.paymentStatus)})</dd>
<dt>Payment reference</dt><dd>${escapeHtml(data.paymentReference)}</dd>
</dl><table><thead><tr><th style="text-align:left">Item</th><th style="text-align:right">Amount</th></tr></thead><tbody>${items}</tbody><tfoot>
<tr><td>Items</td><td>${formatMoney(data.subtotalCents, data.currency)}</td></tr>
<tr><td>Delivery</td><td>${data.shippingFeeCents ? formatMoney(data.shippingFeeCents, data.currency) : "Free"}</td></tr>
${data.taxCents > 0 ? `<tr><td>Tax</td><td>${formatMoney(data.taxCents, data.currency)}</td></tr>` : ""}
${data.additionalFeeCents > 0 ? `<tr><td>Additional fee</td><td>${formatMoney(data.additionalFeeCents, data.currency)}</td></tr>` : ""}
<tr class="total"><td>Total</td><td>${formatMoney(data.totalCents, data.currency)}</td></tr>
</tfoot></table><p>Thank you for your order.</p></body></html>`;
}

/** Responsive, email-client-safe receipt matching the club's order emails. */
export function buildBrandedReceiptHtml(data: ReceiptData): string {
  const addressLines = data.shippingAddress
    ? [
        data.shippingAddress.addressLine1,
        data.shippingAddress.addressLine2,
        [data.shippingAddress.city, data.shippingAddress.region, data.shippingAddress.postalCode].filter(Boolean).join(", "),
        data.shippingAddress.country,
      ].filter((line): line is string => Boolean(line))
    : ["Exuma Yacht Club marina gift shop", "Queen's Highway, George Town, The Bahamas"];
  const address = addressLines.map((line) => escapeHtml(line)).join("<br>");
  const rows = data.items.map((item) => {
    const variant = [item.size, item.color]
      .filter((value): value is string => Boolean(value))
      .map(escapeHtml)
      .join(" · ");
    return `<tr><td style="padding:14px 8px;border-bottom:1px solid #E7DCC6;color:#0D2935;font-size:14px;line-height:20px;"><strong>${escapeHtml(item.name)}</strong>${variant ? `<br><span style="color:#6B7477;font-size:12px;">${variant}</span>` : ""}</td><td style="padding:14px 6px;border-bottom:1px solid #E7DCC6;text-align:center;color:#405054;font-size:13px;">${item.qty}</td><td style="padding:14px 6px;border-bottom:1px solid #E7DCC6;text-align:right;color:#405054;font-size:13px;white-space:nowrap;">${formatMoney(item.priceCents, data.currency)}</td><td style="padding:14px 0;border-bottom:1px solid #E7DCC6;text-align:right;color:#0D2935;font-size:13px;font-weight:bold;white-space:nowrap;">${formatMoney(item.priceCents * item.qty, data.currency)}</td></tr>`;
  }).join("");
  const summaryRow = (label: string, value: string) =>
    `<tr><td style="padding:7px 0;color:#6B7477;font-size:12px;">${escapeHtml(label)}</td><td style="padding:7px 0;text-align:right;color:#0D2935;font-size:13px;font-weight:600;">${escapeHtml(value)}</td></tr>`;
  const totals = `${summaryRow("Items", formatMoney(data.subtotalCents, data.currency))}${summaryRow("Delivery", data.shippingFeeCents ? formatMoney(data.shippingFeeCents, data.currency) : "Free")}${data.taxCents > 0 ? summaryRow("Tax", formatMoney(data.taxCents, data.currency)) : ""}${data.additionalFeeCents > 0 ? summaryRow("Additional fee", formatMoney(data.additionalFeeCents, data.currency)) : ""}<tr><td style="padding:12px 0 0;border-top:1px solid #E7DCC6;color:#0D2935;font-size:15px;font-weight:bold;">Total</td><td style="padding:12px 0 0;border-top:1px solid #E7DCC6;text-align:right;color:#0D2935;font-size:18px;font-weight:bold;">${formatMoney(data.totalCents, data.currency)}</td></tr>`;
  const logo = `${site.url.replace(/\/$/, "")}/logo/EYCflag.png`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>Shop receipt ${escapeHtml(data.orderNumber)}</title></head><body style="margin:0;padding:0;background:#F7F1E5;color:#0D2935;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your Exuma Yacht Club Shop receipt for order ${escapeHtml(data.orderNumber)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F1E5;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#FFFFFF;">
<tr><td align="center" style="background:#0D2935;padding:28px 24px;"><img src="${escapeHtml(logo)}" width="112" alt="Exuma Yacht Club" style="display:block;width:112px;height:auto;border:0;"><div style="margin-top:12px;color:#F7F1E5;font-size:11px;letter-spacing:2px;font-weight:bold;">EXUMA YACHT CLUB SHOP</div><div style="margin-top:5px;color:#B18A4A;font-size:10px;letter-spacing:1.5px;">GEORGE TOWN · BAHAMAS</div></td></tr>
<tr><td style="padding:32px 28px 24px;"><div style="display:inline-block;padding:6px 10px;border:1px solid #B18A4A;color:#96774A;font-size:10px;font-weight:bold;letter-spacing:1.5px;">ORDER RECEIPT</div><h1 style="margin:16px 0 8px;color:#0D2935;font-family:Georgia,'Times New Roman',serif;font-size:29px;line-height:36px;font-weight:normal;">Thank you for your order</h1><p style="margin:0;color:#6B7477;font-size:13px;">Order <strong style="color:#0D2935;">${escapeHtml(data.orderNumber)}</strong> · ${escapeHtml(new Date(data.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }))}</p><p style="margin:20px 0 0;color:#405054;font-size:14px;line-height:23px;">Hello ${escapeHtml(data.customerName)}, here is the receipt you requested for your Exuma Yacht Club Shop order.</p></td></tr>
<tr><td style="padding:0 28px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E7DCC6;border-bottom:1px solid #E7DCC6;">${summaryRow("Customer email", data.email)}${data.phone ? summaryRow("Phone", data.phone) : ""}${summaryRow("Fulfilment", deliveryLabel(data))}${summaryRow("Payment method", paymentLabel(data.paymentMethod, data.fulfillment))}${summaryRow("Payment status", paymentStatusLabel(data))}${summaryRow("Payment reference", data.paymentReference)}<tr><td colspan="2" style="padding:12px 0 4px;color:#96774A;font-size:10px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;">${data.shippingAddress ? "Delivery address" : "Pickup location"}</td></tr><tr><td colspan="2" style="padding:0 0 12px;color:#405054;font-size:13px;line-height:20px;">${address}</td></tr></table></td></tr>
<tr><td style="padding:0 28px 30px;"><h2 style="margin:0 0 10px;color:#0D2935;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:normal;">Order items</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:8px;border-bottom:1px solid #E7DCC6;color:#6B7477;font-size:10px;font-weight:bold;letter-spacing:1px;">ITEM</td><td style="padding:8px 6px;border-bottom:1px solid #E7DCC6;text-align:center;color:#6B7477;font-size:10px;font-weight:bold;letter-spacing:1px;">QTY</td><td style="padding:8px 6px;border-bottom:1px solid #E7DCC6;text-align:right;color:#6B7477;font-size:10px;font-weight:bold;letter-spacing:1px;">UNIT</td><td style="padding:8px 0;border-bottom:1px solid #E7DCC6;text-align:right;color:#6B7477;font-size:10px;font-weight:bold;letter-spacing:1px;">TOTAL</td></tr>${rows}</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">${totals}</table></td></tr>
<tr><td style="background:#0D2935;padding:25px 28px;text-align:center;color:#F7F1E5;"><div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;">Exuma Yacht Club Shop</div><div style="margin-top:8px;color:#C8D0D0;font-size:12px;line-height:20px;">Questions about your order? Call ${escapeHtml(data.contactPhone)}<br><a href="${escapeHtml(data.website)}" style="color:#E2C894;text-decoration:underline;">${escapeHtml(data.website)}</a><br>Thank you for shopping with us.</div></td></tr>
</table></td></tr></table></body></html>`;
}

export function buildReceiptText(data: ReceiptData): string {
  const address = data.shippingAddress
    ? [data.shippingAddress.addressLine1, data.shippingAddress.addressLine2, [data.shippingAddress.city, data.shippingAddress.region, data.shippingAddress.postalCode].filter(Boolean).join(", "), data.shippingAddress.country].filter(Boolean).join("\n")
    : "Exuma Yacht Club marina gift shop, Queen's Highway, George Town, The Bahamas";
  return [
    "EXUMA YACHT CLUB SHOP — ORDER RECEIPT",
    `Order: ${data.orderNumber}`,
    `Date: ${new Date(data.createdAt).toLocaleString("en-US")}`,
    `Customer: ${data.customerName}`,
    `Email: ${data.email}`,
    `Fulfilment: ${deliveryLabel(data)}`,
    `Payment: ${paymentLabel(data.paymentMethod, data.fulfillment)} (${paymentStatusLabel(data)})`,
    `Payment reference: ${data.paymentReference}`,
    "",
    "ORDER ITEMS",
    ...data.items.map((item) => `${item.name}${item.size ? ` · ${item.size}` : ""}${item.color ? ` · ${item.color}` : ""} × ${item.qty} — ${formatMoney(item.priceCents * item.qty, data.currency)}`),
    "",
    `Items: ${formatMoney(data.subtotalCents, data.currency)}`,
    `Delivery: ${data.shippingFeeCents ? formatMoney(data.shippingFeeCents, data.currency) : "Free"}`,
    ...(data.taxCents > 0 ? [`Tax: ${formatMoney(data.taxCents, data.currency)}`] : []),
    ...(data.additionalFeeCents > 0 ? [`Additional fee: ${formatMoney(data.additionalFeeCents, data.currency)}`] : []),
    `TOTAL: ${formatMoney(data.totalCents, data.currency)}`,
    "",
    data.shippingAddress ? "DELIVERY ADDRESS" : "PICKUP LOCATION",
    address,
    "",
    `Questions? Call ${data.contactPhone}`,
    "Thank you for shopping with Exuma Yacht Club.",
  ].join("\n");
}
