"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Result = "checking" | "released" | "pending" | "error";
type ResultState = {
  orderNumber: string;
  attempt: number;
  result: Exclude<Result, "checking">;
} | null;

export function CheckoutCancellationHandler({ orderNumber }: { orderNumber?: string }) {
  const [result, setResult] = useState<ResultState>(null);
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  const visibleResult: Result =
    orderNumber && result?.orderNumber === orderNumber && result.attempt === attempt
      ? result.result
      : orderNumber
        ? "checking"
        : "error";

  useEffect(() => {
    if (!orderNumber) return;
    let active = true;
    void fetch("/api/payments/stripe/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderNumber }),
    }).then(async (response) => {
      if (!response.ok) throw new Error("Cancellation verification failed.");
      return response.json() as Promise<{ paymentStatus?: string }>;
    }).then((body) => {
      if (!active) return;
      if (body.paymentStatus === "paid") {
        router.replace(`/order/${encodeURIComponent(orderNumber)}`);
      } else if (body.paymentStatus === "failed") {
        setResult({ orderNumber, attempt, result: "released" });
      } else {
        setResult({ orderNumber, attempt, result: "pending" });
      }
    }).catch(() => {
      if (active) setResult({ orderNumber, attempt, result: "error" });
    });
    return () => { active = false; };
  }, [attempt, orderNumber, router]);

  if (!orderNumber) return null;

  return (
    <div className="w-full text-sm text-ink-600" aria-live="polite">
      {visibleResult === "checking" && <p>Verifying the Stripe Checkout session…</p>}
      {visibleResult === "released" && (
        <>
          <p>Your payment was not completed. The order was not marked paid, and its reserved inventory is available again.</p>
          <Link href="/checkout" className="mt-3 inline-flex text-sm font-semibold text-navy-900 underline underline-offset-4">
            Return to checkout
          </Link>
        </>
      )}
      {visibleResult === "pending" && (
        <p>Stripe still reports this payment as processing. The order remains reserved until Stripe confirms its final status.</p>
      )}
      {visibleResult === "error" && (
        <>
          <p>We couldn’t verify the Stripe session yet. Inventory remains reserved until its status is confirmed.</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-3 font-semibold text-navy-900 underline underline-offset-4">
            Check again
          </button>
        </>
      )}
    </div>
  );
}
