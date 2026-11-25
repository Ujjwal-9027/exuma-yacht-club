"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, Loader2, TriangleAlert } from "lucide-react";
import { useCart } from "@/components/cart-provider";

type Result = "checking" | "paid" | "failed" | "unavailable";

export function StripePaymentSuccess({ orderNumber }: { orderNumber: string }) {
  const [result, setResult] = useState<Result>("checking");
  const { clear } = useCart();

  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timeout: number | undefined;

    const checkPayment = async () => {
      attempts += 1;
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(orderNumber)}/payment-status?verifyStripe=1`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Payment status could not be checked.");
        const body = (await response.json()) as { paymentStatus?: string };
        if (!active) return;
        if (body.paymentStatus === "paid") {
          clear();
          setResult("paid");
          timeout = window.setTimeout(() => {
            window.location.replace(`/order/${encodeURIComponent(orderNumber)}`);
          }, 2200);
          return;
        }
        if (body.paymentStatus === "failed") {
          setResult("failed");
          timeout = window.setTimeout(() => {
            window.location.replace(`/checkout/cancelled?order=${encodeURIComponent(orderNumber)}`);
          }, 1800);
          return;
        }
      } catch {
        // Retry transient status or network errors before showing a fallback.
      }

      if (attempts >= 40) {
        setResult("unavailable");
      } else {
        timeout = window.setTimeout(checkPayment, 3000);
      }
    };

    void checkPayment();
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [clear, orderNumber]);

  const paid = result === "paid";
  const failed = result === "failed";

  return (
    <section className="min-h-[55vh] px-5 pt-20 pb-14 lg:pt-28" aria-live="polite">
      <div className="mx-auto max-w-xl border border-sand-300 bg-white p-7 text-center sm:p-10">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ivory-100">
          {paid ? (
            <CheckCircle2 className="h-7 w-7 text-emerald-700" aria-hidden="true" />
          ) : failed ? (
            <TriangleAlert className="h-7 w-7 text-[#8f3526]" aria-hidden="true" />
          ) : result === "unavailable" ? (
            <Clock3 className="h-7 w-7 text-gold-600" aria-hidden="true" />
          ) : (
            <Loader2 className="h-7 w-7 animate-spin text-gold-600" aria-hidden="true" />
          )}
        </div>
        <p className="overline-label mt-6">Exuma Yacht Club</p>
        <h1 className="mt-3 font-display text-3xl text-navy-900">
          {paid
            ? "Payment complete"
            : failed
              ? "Payment not completed"
              : result === "unavailable"
                ? "Payment confirmation is taking longer"
                : "Confirming your payment"}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink-600">
          {paid
            ? "Your payment is confirmed. Redirecting you to your order details…"
            : failed
              ? "Stripe could not confirm the payment. Returning you to the payment status page…"
              : result === "unavailable"
                ? "Your payment may still be processing. You can open your order to check its latest status."
                : "Please wait while we verify your payment securely with Stripe."}
        </p>
        <p className="mt-5 text-xs text-ink-400">Order reference: {orderNumber}</p>
        {result === "unavailable" && (
          <Link
            href={`/order/${encodeURIComponent(orderNumber)}`}
            className="mt-6 inline-flex border border-navy-900 bg-navy-900 px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-transparent hover:text-navy-900"
          >
            View order details
          </Link>
        )}
      </div>
    </section>
  );
}
