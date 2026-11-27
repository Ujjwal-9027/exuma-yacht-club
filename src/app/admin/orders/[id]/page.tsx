import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Mail,
  MapPin,
  Package,
  Phone,
  UserRound,
} from "lucide-react";
import { AdminShell } from "@/components/admin-shell";
import {
  CopyButton,
  FulfillmentForm,
  OrderItemThumbnail,
  PrintOrderButton,
  ResendConfirmationForm,
} from "@/components/admin-order-controls";
import { updateOrderShippingAddressAction } from "@/app/admin/actions";
import { db } from "@/db";
import type { Order, OrderActivity, Product } from "@/db/schema";
import { formatDate, formatMoney } from "@/lib/format";
import { getPirateShipAddressIssues } from "@/lib/pirate-ship-export";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin — Order details",
  robots: { index: false, follow: false },
};

const cardClass =
  "rounded-md border border-sand-300 bg-white p-5 shadow-sm sm:p-6";
const labelClass =
  "text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-700";

type ActivityEntry = Pick<
  OrderActivity,
  "id" | "description" | "actor" | "createdAt"
> & { kind: OrderActivity["kind"] | "order_placed" };

function titleCase(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusStyle(status: string): string {
  if (["paid", "delivered", "fulfilled", "ready"].includes(status)) {
    return "border-[#b8d3c4] bg-[#edf6f0] text-[#315d42]";
  }
  if (["failed", "cancelled", "refunded"].includes(status)) {
    return "border-[#e3c2bb] bg-[#fbf1ef] text-[#8f3526]";
  }
  return "border-sand-300 bg-ivory-100 text-ink-700";
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${statusStyle(status)}`}
    >
      {titleCase(status)}
    </span>
  );
}

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function shippingMethodLabel(order: Order): string {
  if (order.fulfillment !== "ship") return "Collect at dock";
  switch (order.shippingMethodId) {
    case "miami_local":
      return "Free Local Delivery";
    case "usps_ground":
      return "USPS Ground";
    case "usps_priority":
      return "USPS Priority";
    case "first_class_international":
      return "First Class International";
    case "store_pickup":
      return "Store Pickup";
    default:
      return order.shippingMethodName || "Shipping method not recorded";
  }
}

function paymentMethodLabel(method: string): string {
  if (method === "paypal") return "PayPal";
  if (method === "stripe") return "Stripe";
  if (method === "at_pickup") return "At pickup";
  if (method.startsWith("demo_")) return "Demo payment";
  return method || "Not recorded";
}

function productDetails(product: Product | undefined, size?: string | null, color?: string | null) {
  const variant = product?.variants?.find(
    (item) => (item.size ?? null) === (size ?? null) && (item.color ?? null) === (color ?? null),
  );
  return {
    sku: variant?.sku || product?.sku || null,
    image:
      product?.images?.find((item) => item.isMain)?.url ||
      product?.image ||
      "",
  };
}

function activityForOrder(
  order: Order,
  events: OrderActivity[],
): ActivityEntry[] {
  const entries: ActivityEntry[] = [
    {
      id: `order-placed-${order.id}`,
      kind: "order_placed",
      description: "Order placed.",
      actor: "System",
      createdAt: order.createdAt,
    },
    ...events,
  ];

  if (
    order.paymentStatus === "paid" &&
    order.paymentDate &&
    !events.some((event) => event.kind === "payment_verified")
  ) {
    entries.push({
      id: `payment-verified-${order.id}`,
      kind: "payment_verified",
      description: "Payment verified.",
      actor: paymentMethodLabel(order.paymentMethod),
      createdAt: order.paymentDate,
    });
  }
  if (
    order.customerConfirmationEmailSentAt &&
    !events.some((event) => event.kind === "confirmation_email_sent")
  ) {
    entries.push({
      id: `confirmation-sent-${order.id}`,
      kind: "confirmation_email_sent",
      description: "Order confirmation email sent.",
      actor: "System",
      createdAt: order.customerConfirmationEmailSentAt,
    });
  }
  return entries.sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );
}

const actionMessages: Record<string, string> = {
  "cancel-reason": "Enter a cancellation reason before cancelling this order.",
  "confirmation-unavailable":
    "A confirmation email can only be resent after payment is recorded as paid.",
  "confirmation-rate-limit":
    "The confirmation email resend limit has been reached. Try again later.",
  "confirmation-failed":
    "The email provider did not confirm delivery. No successful send was recorded.",
  "tracking-url":
    "Enter a valid HTTP or HTTPS tracking URL no longer than 2,048 characters.",
  "fulfilment-conflict":
    "This order changed while you were editing it. Review the latest details and try again.",
  "shipping-address":
    "Enter a complete shipping address, including the shipping recipient, before saving.",
};

const noticeMessages: Record<string, string> = {
  "fulfilment-saved": "Fulfilment changes saved.",
  "confirmation-sent": "The email provider confirmed the confirmation email was sent.",
  "shipping-address-saved": "Shipping address saved.",
};

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const orderId = Number(id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) notFound();

  const order = await db.getOrderById(orderId);
  if (!order) notFound();
  const [events, products] = await Promise.all([
    db.listOrderActivity(order.id),
    db.getProductsBySlugs([...new Set(order.items.map((item) => item.slug))]),
  ]);
  const currentStatus = order.fulfillmentStatus ?? order.status;
  const methodLabel = shippingMethodLabel(order);
  const productBySlug = new Map(products.map((product) => [product.slug, product]));
  const addressLines = order.shippingAddress
    ? [
        order.shippingAddress.recipientName,
        order.shippingAddress.addressLine1,
        order.shippingAddress.addressLine2,
        [
          order.shippingAddress.city,
          order.shippingAddress.region,
          order.shippingAddress.postalCode,
        ]
          .filter(Boolean)
          .join(", "),
        order.shippingAddress.country,
      ].filter(Boolean)
    : [];
  const activity = activityForOrder(order, events);
  const errorMessage = query.error ? actionMessages[query.error] : undefined;
  const noticeMessage = query.notice ? noticeMessages[query.notice] : undefined;
  const carrierShipping =
    order.fulfillment === "ship" && order.shippingMethodId !== "miami_local";

  return (
    <AdminShell title="Order details" printContentOnly>
      <div className="admin-order-details space-y-6">
        <header className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className="print:hidden">
              <ol className="flex items-center gap-2 text-xs text-ink-500">
                <li>
                  <Link
                    href="/admin/orders"
                    className="underline decoration-gold-500 underline-offset-2 hover:text-navy-900"
                  >
                    Orders
                  </Link>
                </li>
                <li aria-hidden="true">
                  <ChevronRight className="h-3.5 w-3.5" />
                </li>
                <li className="font-medium text-navy-900" aria-current="page">
                  Order details
                </li>
              </ol>
            </nav>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-800 hover:text-gold-700 print:hidden"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to orders
            </Link>
          </div>

          <div className="flex flex-col justify-between gap-5 border-b border-sand-300 pb-5 lg:flex-row lg:items-end">
            <div className="min-w-0">
              <p className={labelClass}>Order</p>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <h2 className="break-all font-display text-3xl text-navy-900 sm:text-4xl">
                  {order.orderNumber}
                </h2>
                <CopyButton value={order.orderNumber} label="Copy number" />
              </div>
              <p className="mt-2 text-sm text-ink-500">
                Placed {formatDateTime(order.createdAt)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={order.paymentStatus} />
              <StatusBadge status={currentStatus} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <PrintOrderButton />
            {order.paymentStatus === "paid" && (
              <ResendConfirmationForm orderId={order.id} />
            )}
          </div>
        </header>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-md border border-[#e3c2bb] bg-[#fbf1ef] p-4 text-sm text-[#8f3526]"
          >
            {errorMessage}
          </p>
        )}
        {noticeMessage && (
          <p
            role="status"
            className="rounded-md border border-[#b8d3c4] bg-[#edf6f0] p-4 text-sm text-[#315d42]"
          >
            {noticeMessage}
          </p>
        )}

        <section
          aria-label="Order overview"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="rounded-md border border-sand-300 bg-white p-4">
            <p className={labelClass}>Order total</p>
            <p className="mt-2 font-display text-2xl text-navy-900">
              {formatMoney(order.totalCents, order.currency)}
            </p>
          </div>
          <div className="rounded-md border border-sand-300 bg-white p-4">
            <p className={labelClass}>Payment</p>
            <div className="mt-2">
              <StatusBadge status={order.paymentStatus} />
            </div>
          </div>
          <div className="rounded-md border border-sand-300 bg-white p-4">
            <p className={labelClass}>Fulfilment</p>
            <div className="mt-2">
              <StatusBadge status={currentStatus} />
            </div>
          </div>
          <div className="rounded-md border border-sand-300 bg-white p-4">
            <p className={labelClass}>Shipping method</p>
            <p className="mt-2 text-sm font-semibold text-navy-900">
              {methodLabel}
            </p>
            {order.fulfillment === "ship" && (
              <p className="mt-1 text-xs text-ink-500">
                {formatMoney(order.shippingFeeCents ?? 0, order.currency)}
              </p>
            )}
          </div>
        </section>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
          <div className="min-w-0 space-y-5">
            <section className={cardClass}>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-sand-200 pb-4">
                <div>
                  <p className={labelClass}>Products</p>
                  <h3 className="mt-1 font-display text-2xl text-navy-900">
                    Order items
                  </h3>
                </div>
                <span className="text-xs text-ink-500">
                  {order.items.length}{" "}
                  {order.items.length === 1 ? "item" : "items"}
                </span>
              </div>

              <ul className="divide-y divide-sand-200">
                {order.items.map((item, index) => {
                  const product = productBySlug.get(item.slug);
                  const details = productDetails(product, item.size, item.color);
                  const image = item.image || details.image;
                  return (
                    <li
                      key={`${item.slug}-${index}`}
                      className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <OrderItemThumbnail
                          key={image}
                          src={image}
                          alt={item.name}
                        />
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-navy-900">
                            {item.name}
                          </p>
                          {(item.size || item.color) && (
                            <p className="mt-1 text-xs text-ink-500">
                              {[item.size && `Size ${item.size}`, item.color]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                          {details.sku && (
                            <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-ink-400">
                              SKU: {details.sku}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-end justify-between gap-4 text-sm sm:shrink-0 sm:items-end sm:gap-8">
                        <p className="text-xs text-ink-500">
                          {formatMoney(item.priceCents, order.currency)} ×{" "}
                          {item.qty}
                        </p>
                        <p className="font-semibold text-navy-900">
                          {formatMoney(
                            item.priceCents * item.qty,
                            order.currency,
                          )}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <dl className="space-y-2 border-t border-sand-200 pt-4 text-sm">
                <div className="flex justify-between gap-4 text-ink-600">
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(order.subtotalCents, order.currency)}</dd>
                </div>
                {(order.discountCents ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 text-ink-600">
                    <dt>Discount</dt>
                    <dd>
                      −{formatMoney(order.discountCents ?? 0, order.currency)}
                    </dd>
                  </div>
                )}
                {(order.taxCents ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 text-ink-600">
                    <dt>Tax</dt>
                    <dd>{formatMoney(order.taxCents ?? 0, order.currency)}</dd>
                  </div>
                )}
                {(order.additionalFeeCents ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 text-ink-600">
                    <dt>Additional fees</dt>
                    <dd>
                      {formatMoney(
                        order.additionalFeeCents ?? 0,
                        order.currency,
                      )}
                    </dd>
                  </div>
                )}
                {order.fulfillment === "ship" && (
                  <div className="flex justify-between gap-4 text-ink-600">
                    <dt>Shipping</dt>
                    <dd>
                      {formatMoney(
                        order.shippingFeeCents ?? 0,
                        order.currency,
                      )}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-sand-200 pt-3 font-semibold text-navy-900">
                  <dt>Grand total</dt>
                  <dd>{formatMoney(order.totalCents, order.currency)}</dd>
                </div>
              </dl>
            </section>

            <section className={cardClass}>
              <div className="border-b border-sand-200 pb-4">
                <p className={labelClass}>History</p>
                <h3 className="mt-1 font-display text-2xl text-navy-900">
                  Order activity
                </h3>
              </div>
              {activity.length === 0 ? (
                <p className="pt-5 text-sm text-ink-500">
                  No activity has been recorded for this order yet.
                </p>
              ) : (
                <ol className="mt-5 space-y-5">
                  {activity.map((entry) => (
                    <li key={entry.id} className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-gold-500 bg-ivory-50"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-navy-900">
                          {entry.description}
                        </p>
                        <p className="mt-1 text-xs text-ink-500">
                          {formatDateTime(entry.createdAt)} · {entry.actor}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              <p className="mt-5 border-t border-sand-200 pt-4 text-xs leading-relaxed text-ink-400">
                Only recorded events appear here. Earlier status changes may not
                be available.
              </p>
            </section>
          </div>

          <aside className="min-w-0 space-y-5">
            <section id="confirmation-email" className={cardClass}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ivory-100 text-navy-800">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className={labelClass}>Customer</p>
                  <h3 className="mt-1 font-display text-xl text-navy-900">
                    {order.customerName}
                  </h3>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <p className="flex items-center gap-2 text-xs text-ink-500">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    Email
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <a
                      href={`mailto:${order.email}`}
                      className="break-all text-sm font-medium text-navy-800 underline decoration-gold-500 underline-offset-2"
                    >
                      {order.email}
                    </a>
                    <CopyButton value={order.email} label="Copy email" />
                  </div>
                </div>
                {order.phone && (
                  <div>
                    <p className="flex items-center gap-2 text-xs text-ink-500">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      Phone
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${order.phone}`}
                        className="text-sm font-medium text-navy-800 underline decoration-gold-500 underline-offset-2"
                      >
                        {order.phone}
                      </a>
                      <CopyButton value={order.phone} label="Copy phone" />
                    </div>
                  </div>
                )}
                {order.notes && (
                  <div className="border-t border-sand-200 pt-4">
                    <p className={labelClass}>Customer note</p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-700">
                      {order.notes}
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ivory-100 text-navy-800">
                  {order.fulfillment === "ship" ? (
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Package className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className={labelClass}>Delivery</p>
                  <h3 className="mt-1 font-display text-xl text-navy-900">
                    {methodLabel}
                  </h3>
                </div>
              </div>
              {order.fulfillment === "ship" ? (
                <div className="mt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-ink-500">Shipping fee</p>
                      <p className="mt-1 text-sm font-semibold text-navy-900">
                        {formatMoney(
                          order.shippingFeeCents ?? 0,
                          order.currency,
                        )}
                      </p>
                    </div>
                    {order.shippingMethodId === "miami_local" && (
                      <StatusBadge status={currentStatus} />
                    )}
                  </div>
                  {order.shippingMethodId === "miami_local" && (
                    <p className="mt-4 text-xs text-ink-500">
                      Local delivery status: {titleCase(currentStatus)}
                    </p>
                  )}
                  <div className="mt-5 border-t border-sand-200 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={labelClass}>Shipping address</p>
                      {addressLines.length > 0 && (
                        <CopyButton
                          value={addressLines.join("\n")}
                          label="Copy address"
                        />
                      )}
                    </div>
                    {order.shippingAddress ? (
                      <address className="mt-3 space-y-1 break-words text-sm leading-relaxed text-ink-700 not-italic">
                        <p className="font-semibold text-navy-900">
                          {order.shippingAddress.recipientName || "Recipient not recorded"}
                        </p>
                        <p>{order.shippingAddress.addressLine1}</p>
                        {order.shippingAddress.addressLine2 && (
                          <p>{order.shippingAddress.addressLine2}</p>
                        )}
                        <p>
                          {[
                            order.shippingAddress.city,
                            order.shippingAddress.region,
                            order.shippingAddress.postalCode,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                        <p>{order.shippingAddress.country}</p>
                      </address>
                    ) : (
                      <p className="mt-3 text-sm text-ink-500">
                        No shipping address was recorded for this order.
                      </p>
                    )}
                    <p className="mt-4 border-t border-sand-200 pt-3 text-xs text-ink-600">
                      Pirate Ship export:{" "}
                      {order.pirateShipLastExportedAt
                        ? `Exported ${formatDateTime(order.pirateShipLastExportedAt)}`
                        : "Not exported"}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-sand-200 pt-4">
                    <h4 className={labelClass}>Correct shipping address</h4>
                    {order.shippingAddress &&
                      getPirateShipAddressIssues(order.shippingAddress).length > 0 && (
                        <p className="mt-2 text-xs text-[#8f3526]">
                          Missing or invalid: {getPirateShipAddressIssues(order.shippingAddress).join(", ")}.
                        </p>
                      )}
                    <form
                      action={updateOrderShippingAddressAction.bind(null, order.id)}
                      className="mt-3 grid gap-3 sm:grid-cols-2"
                    >
                      <label className="text-xs text-ink-600 sm:col-span-2">
                        Shipping recipient
                        <input
                          name="recipientName"
                          required
                          maxLength={120}
                          defaultValue={order.shippingAddress?.recipientName ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600 sm:col-span-2">
                        Address Line 1
                        <input
                          name="addressLine1"
                          required
                          maxLength={160}
                          defaultValue={order.shippingAddress?.addressLine1 ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600 sm:col-span-2">
                        Address Line 2
                        <input
                          name="addressLine2"
                          maxLength={160}
                          defaultValue={order.shippingAddress?.addressLine2 ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600">
                        City
                        <input
                          name="city"
                          required
                          maxLength={100}
                          defaultValue={order.shippingAddress?.city ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600">
                        State / Province
                        <input
                          name="region"
                          maxLength={100}
                          defaultValue={order.shippingAddress?.region ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600">
                        ZIP / Postal code
                        <input
                          name="postalCode"
                          maxLength={30}
                          defaultValue={order.shippingAddress?.postalCode ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <label className="text-xs text-ink-600">
                        Country
                        <input
                          name="country"
                          required
                          maxLength={100}
                          defaultValue={order.shippingAddress?.country ?? ""}
                          className="field mt-1"
                        />
                      </label>
                      <button
                        type="submit"
                        className="border border-navy-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-navy-900 transition-colors hover:bg-navy-900 hover:text-ivory-50 sm:col-span-2"
                      >
                        Save shipping address
                      </button>
                    </form>
                  </div>
                  {(order.shippingCarrier ||
                    order.trackingNumber ||
                    order.trackingUrl) && (
                    <div className="mt-4 border-t border-sand-200 pt-4 text-sm">
                      {order.shippingCarrier && (
                        <p className="text-ink-600">
                          Carrier: {order.shippingCarrier}
                        </p>
                      )}
                      {order.trackingNumber && (
                        <p className="mt-1 break-all text-ink-600">
                          Tracking: {order.trackingNumber}
                        </p>
                      )}
                      {order.trackingUrl && (
                        <a
                          href={order.trackingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-2"
                        >
                          Open tracking page
                          <ExternalLink
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm leading-relaxed text-ink-600">
                  {order.pickupLocation || "Collect at dock"}
                </p>
              )}
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ivory-100 text-navy-800">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className={labelClass}>Payment</p>
                  <h3 className="mt-1 font-display text-xl text-navy-900">
                    Payment details
                  </h3>
                </div>
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-ink-500">Status</dt>
                  <dd>
                    <StatusBadge status={order.paymentStatus} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-500">Provider / method</dt>
                  <dd className="text-right font-medium text-navy-900">
                    {paymentMethodLabel(order.paymentMethod)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-500">Paid amount</dt>
                  <dd className="font-medium text-navy-900">
                    {order.amountPaidCents === undefined
                      ? "Not recorded"
                      : formatMoney(order.amountPaidCents, order.currency)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-500">Payment time</dt>
                  <dd className="text-right text-navy-900">
                    {order.paymentDate
                      ? formatDateTime(order.paymentDate)
                      : "Not recorded"}
                  </dd>
                </div>
                {order.paymentReference && (
                  <div className="border-t border-sand-200 pt-3">
                    <dt className="text-ink-500">Transaction reference</dt>
                    <dd className="mt-1 break-all font-mono text-xs text-navy-900">
                      {order.paymentReference}
                    </dd>
                  </div>
                )}
              </dl>
              <p className="mt-4 border-t border-sand-200 pt-4 text-xs leading-relaxed text-ink-400">
                Payment status is read-only and reflects the stored payment
                record. It cannot be changed from this page.
              </p>
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ivory-100 text-navy-800">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className={labelClass}>Customer communication</p>
                  <h3 className="mt-1 font-display text-xl text-navy-900">
                    Confirmation email
                  </h3>
                </div>
              </div>
              <p className="mt-4 text-sm text-ink-600">
                {order.customerConfirmationEmailSentAt
                  ? `Last successful send: ${formatDateTime(order.customerConfirmationEmailSentAt)}`
                  : "No successful email delivery is recorded."}
              </p>
              {order.paymentStatus !== "paid" && (
                <p className="mt-4 text-xs leading-relaxed text-ink-400">
                  Resending is available after payment is recorded as paid.
                </p>
              )}
            </section>

            <section className={cardClass}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ivory-100 text-navy-800">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className={labelClass}>Order operations</p>
                  <h3 className="mt-1 font-display text-xl text-navy-900">
                    Fulfilment
                  </h3>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-sand-200 bg-ivory-100 p-3">
                <span className="text-xs text-ink-500">Current status</span>
                <StatusBadge status={currentStatus} />
              </div>
              {currentStatus === "cancelled" && order.cancellationReason && (
                <p className="mt-4 rounded-md border border-[#e3c2bb] bg-[#fbf1ef] p-3 text-sm text-[#8f3526]">
                  <span className="font-semibold">Cancellation reason:</span>{" "}
                  {order.cancellationReason}
                </p>
              )}
              {order.fulfillment === "ship" &&
                order.shippingMethodId === "miami_local" && (
                  <p className="mt-4 text-xs leading-relaxed text-ink-500">
                    Local delivery does not require a carrier or tracking
                    number.
                  </p>
                )}
              <div className="print:hidden">
                <FulfillmentForm
                  orderId={order.id}
                  currentStatus={currentStatus}
                  shippingCarrier={order.shippingCarrier ?? ""}
                  trackingNumber={order.trackingNumber ?? ""}
                  trackingUrl={order.trackingUrl ?? ""}
                  cancellationReason={order.cancellationReason ?? ""}
                  isCarrierShipping={carrierShipping}
                />
              </div>
              {currentStatus === "cancelled" && (
                <p className="mt-4 text-xs leading-relaxed text-ink-400">
                  Cancellation does not issue a refund. Use the existing
                  authorized payment workflow for any refund.
                </p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </AdminShell>
  );
}
