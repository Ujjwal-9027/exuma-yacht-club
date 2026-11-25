"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock3, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { formatMoney } from "@/lib/format";

type PaymentState = "pending" | "paid" | "failed";

export function PaymentStatusCheck({
  orderNumber,
  initialStatus,
  amountCents,
  currency,
}: {
  orderNumber: string;
  initialStatus: string;
  amountCents: number;
  currency: string;
}) {
  const [status, setStatus] = useState<PaymentState>(
    initialStatus === "paid" ? "paid" : "pending",
  );
  const [timedOut, setTimedOut] = useState(false);
  const { clear } = useCart();
  const router = useRouter();

  useEffect(() => {
    if (status !== "pending") return;
    let active = true;
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const verifyStripe = attempts === 1 || attempts % 5 === 0 ? "?verifyStripe=1" : "";
        const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/payment-status${verifyStripe}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const body = (await response.json()) as { paymentStatus?: string };
        if (!active) return;
        if (body.paymentStatus === "paid" || body.paymentStatus === "failed") {
          setStatus(body.paymentStatus);
        }
      } catch {
        // Keep the order in a pending state while the status service is unavailable.
      }
      if (attempts >= 40) {
        window.clearInterval(timer);
        if (active) setTimedOut(true);
      }
    }, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [orderNumber, status]);

  useEffect(() => {
    if (status === "paid") {
      clear();
      router.refresh();
    }
  }, [clear, router, status]);

  useEffect(() => {
    if (status === "failed") {
      router.replace(`/checkout/cancelled?order=${encodeURIComponent(orderNumber)}`);
    }
  }, [orderNumber, router, status]);

  return (
    <section className="mt-8 border border-sand-300 bg-ivory-100 p-5" aria-live="polite">
      <div className="flex items-start gap-3">
        {status === "paid" ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
        ) : status === "failed" ? (
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#8f3526]" aria-hidden="true" />
        ) : timedOut ? (
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
        ) : (
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-gold-600" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <h2 className="font-display text-xl text-navy-900">
            {status === "paid" ? "Payment confirmed" : status === "failed" ? "Payment unsuccessful" : timedOut ? "Payment confirmation pending" : "Processing Your Payment"}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            {status === "paid"
              ? "Stripe has confirmed your payment. Your order is now marked as paid."
              : status === "failed"
                ? "Stripe could not confirm this payment. You can return to checkout and place your order again."
                : "Please wait while we securely verify your payment. Do not close or refresh this page."}
          </p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-ink-500">Order reference</dt><dd className="font-semibold text-navy-900">{orderNumber}</dd></div>
            <div><dt className="text-xs text-ink-500">Payment amount</dt><dd className="font-semibold text-navy-900">{formatMoney(amountCents, currency)}</dd></div>
            <div className="flex items-center gap-2 self-end text-xs font-medium text-ink-600"><ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />Secure payment verification</div>
          </dl>
          {status === "failed" && (
            <Link href="/checkout" className="mt-4 inline-block text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">Return to checkout</Link>
          )}
          {timedOut && status === "pending" && <p className="mt-3 text-xs text-ink-500">Your payment may still be processing. This page will show the verified status when you return.</p>}
        </div>
      </div>
    </section>
  );
}
