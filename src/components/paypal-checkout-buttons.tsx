"use client";

import { useRef, useState } from "react";
import {
  PayPalButtons as PayPalSdkButtons,
  PayPalScriptProvider,
} from "@paypal/react-paypal-js";

type CheckoutPayload = Record<string, unknown>;

export function PayPalCheckoutButtons({
  clientId,
  getPayload,
  totalCents,
  disabled,
  onComplete,
  onError,
  onCancel,
}: {
  clientId: string;
  getPayload: () => CheckoutPayload | null;
  totalCents: number;
  disabled: boolean;
  onComplete: (orderNumber: string) => void;
  onError: (message: string) => void;
  onCancel: () => void;
}) {
  const activeOrder = useRef<{ orderNumber: string; paypalOrderId: string } | null>(
    null,
  );
  const checkoutError = useRef<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [paypalRequested, setPaypalRequested] = useState(false);

  if (!paypalRequested) {
    return (
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-ink-500">
          Continuing opens PayPal to process your payment. PayPal’s own privacy
          terms apply to its checkout.
        </p>
        <button
          type="button"
          onClick={() => setPaypalRequested(true)}
          disabled={disabled}
          className="inline-flex min-h-12 w-full items-center justify-center border border-[#003087] bg-[#003087] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#00256b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Continue with PayPal
        </button>
      </div>
    );
  }

  return (
    <div aria-busy={processing || disabled}>
      <PayPalScriptProvider
        options={{
          clientId,
          currency: "USD",
          intent: "capture",
          components: "buttons",
        }}
      >
        <PayPalSdkButtons
          disabled={disabled || processing}
          forceReRender={[totalCents, disabled]}
          style={{
            layout: "vertical",
            color: "blue",
            shape: "rect",
            label: "paypal",
            height: 48,
            tagline: false,
          }}
          createOrder={async () => {
            checkoutError.current = null;
            const payload = getPayload();
            if (!payload) {
              checkoutError.current =
                "Please complete the required order details before paying.";
              throw new Error(checkoutError.current);
            }
            setProcessing(true);
            try {
              const response = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const body = (await response.json()) as {
                ok?: boolean;
                orderNumber?: string;
                paymentProviderOrderId?: string;
                error?: string;
              };
              if (
                !response.ok ||
                !body.ok ||
                !body.orderNumber ||
                !body.paymentProviderOrderId
              ) {
                checkoutError.current =
                  body.error || "PayPal checkout could not be started.";
                throw new Error(checkoutError.current);
              }
              activeOrder.current = {
                orderNumber: body.orderNumber,
                paypalOrderId: body.paymentProviderOrderId,
              };
              return body.paymentProviderOrderId;
            } catch (error) {
              setProcessing(false);
              if (!checkoutError.current) {
                checkoutError.current =
                  "We couldn't connect to start PayPal checkout. Please try again.";
              }
              throw error;
            }
          }}
          onApprove={async (data) => {
            const active = activeOrder.current;
            if (!active || active.paypalOrderId !== data.orderID) {
              setProcessing(false);
              onError("This PayPal approval does not match the current order.");
              return;
            }
            try {
              const response = await fetch("/api/payments/paypal/capture", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderNumber: active.orderNumber,
                  paypalOrderId: data.orderID,
                }),
              });
              const body = (await response.json()) as {
                ok?: boolean;
                orderNumber?: string;
                error?: string;
              };
              if (!response.ok || !body.ok) {
                throw new Error(
                  body.error || "PayPal could not confirm your payment.",
                );
              }
              onComplete(active.orderNumber);
            } catch (error) {
              setProcessing(false);
              onError(
                error instanceof Error
                  ? error.message
                  : "PayPal could not confirm your payment.",
              );
            }
          }}
          onCancel={async () => {
            const active = activeOrder.current;
            activeOrder.current = null;
            setProcessing(false);
            if (active) {
              try {
                const response = await fetch("/api/payments/paypal/cancel", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(active),
                });
                if (!response.ok) {
                  onError("PayPal checkout was cancelled, but the order status could not be updated.");
                  return;
                }
              } catch {
                onError("PayPal checkout was cancelled, but the order status could not be updated.");
                return;
              }
            }
            onCancel();
          }}
          onError={(error) => {
            setProcessing(false);
            const sdkMessage =
              "message" in error && typeof error.message === "string"
                ? error.message
                : null;
            const message =
              checkoutError.current ||
              sdkMessage ||
              "PayPal checkout could not be completed. Please try again.";
            checkoutError.current = null;
            onError(message);
          }}
        />
      </PayPalScriptProvider>
    </div>
  );
}
