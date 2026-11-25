import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { ButtonLink, Container } from "@/components/ui";
import { CheckoutCancellationHandler } from "@/components/checkout-cancellation-handler";

export const metadata: Metadata = {
  title: "Payment not completed",
  robots: { index: false },
};

export default async function CheckoutCancelledPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  const orderNumber = order && /^EYC-[A-Z0-9]+$/.test(order) ? order : undefined;

  return (
    <section className="py-14 lg:py-20">
      <Container className="max-w-3xl">
        <div className="border border-sand-300 bg-white p-7 sm:p-12">
          <TriangleAlert className="h-11 w-11 text-[#8f3526]" strokeWidth={1.5} aria-hidden="true" />
          <p className="overline-label mt-6">Payment</p>
          <h1 className="mt-3 font-display text-3xl text-navy-900 sm:text-4xl">
            Checkout cancelled
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-600">
            We’re checking the Checkout session before updating your order or releasing its reserved inventory.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <CheckoutCancellationHandler orderNumber={orderNumber} />
            {!orderNumber && <ButtonLink href="/checkout">Return to checkout</ButtonLink>}
            <Link
              href="/shop"
              className="inline-flex items-center justify-center border border-navy-900 px-6 py-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-navy-900 transition-colors hover:bg-navy-900 hover:text-ivory-50"
            >
              Back to the shop
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
