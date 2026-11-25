import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, PackageSearch } from "lucide-react";
import { db } from "@/db";
import { Container } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { ORDER_LOOKUP_COOKIE, getOrderLookupEmail } from "@/lib/order-lookup-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your Orders", robots: { index: false } };

const STATUS_LABELS: Record<string, string> = {
  pending: "Received",
  processing: "Processing",
  ready: "Ready for pickup",
  shipped: "Shipped",
  delivered: "Delivered",
  fulfilled: "Completed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export default async function OrderLookupResultsPage() {
  const cookieStore = await cookies();
  const email = getOrderLookupEmail(cookieStore.get(ORDER_LOOKUP_COOKIE)?.value);
  if (!email) redirect("/order-lookup");

  const orders = await db.getOrdersByEmail(email, 50);
  return (
    <section className="pt-20 pb-14 lg:py-20">
      <Container className="max-w-4xl">
        <div className="border border-sand-300 bg-white p-7 sm:p-12">
          <PackageSearch className="h-10 w-10 text-gold-600" strokeWidth={1.5} aria-hidden="true" />
          <p className="overline-label mt-6">Order lookup</p>
          <h1 className="mt-3 font-display text-3xl text-navy-900 sm:text-4xl">Your orders</h1>
          <p className="mt-3 text-sm text-ink-500">Orders placed with <span className="font-semibold text-navy-900">{email}</span></p>

          {orders.length ? (
            <ul className="mt-8 divide-y divide-sand-200 border-y border-sand-200">
              {orders.map((order) => {
                const status = order.fulfillmentStatus ?? order.status;
                return (
                  <li key={order.orderNumber} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.13em] text-ink-400">{new Date(order.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</p>
                      <h2 className="mt-1 font-display text-lg text-navy-900">{order.orderNumber}</h2>
                      <p className="mt-1 text-sm text-ink-500">
                        {order.items.length} item{order.items.length === 1 ? "" : "s"} · {STATUS_LABELS[status] ?? status} · {order.paymentStatus === "paid" ? "Paid" : order.paymentStatus === "failed" ? "Payment failed" : "Payment pending"}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-5 sm:justify-end">
                      <span className="text-sm font-semibold text-navy-900">{formatMoney(order.totalCents, order.currency)}</span>
                      <Link href={`/order/${encodeURIComponent(order.orderNumber)}`} className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-navy-900 underline decoration-gold-500 underline-offset-4">
                        View details <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-8 border border-sand-200 bg-ivory-100 p-5 text-sm text-ink-600">No orders were found for this email address.</p>
          )}
          <Link href="/shop" className="mt-8 inline-flex text-xs font-semibold uppercase tracking-[0.12em] text-navy-900 underline decoration-gold-500 underline-offset-4">Back to the shop</Link>
        </div>
      </Container>
    </section>
  );
}
