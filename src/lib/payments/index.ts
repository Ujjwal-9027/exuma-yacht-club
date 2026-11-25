/**
 * PAYMENT GATEWAY ADAPTER
 * ────────────────────────────────────────────────────────────────────────
 * The store talks to payments ONLY through the PaymentProvider interface.
 * The default provider is "manual": the order is recorded as pay-at-pickup
 * and no online payment is taken. Online providers process payment during
 * checkout and are selected via the PAYMENT_PROVIDER env var.
 *
 * Payment gateways are selected server-side using PAYMENT_PROVIDER.
 */

import { paypalProvider } from "@/lib/payments/paypal";

export type CheckoutInput = {
  orderNumber: string;
  items: { name: string; qty: number; priceCents: number; size?: string | null; color?: string | null }[];
  totalCents: number;
  taxCents?: number;
  additionalFeeCents?: number;
  currency: string;
  customer: { name: string; email: string; phone: string | null };
  fulfillment: "pickup" | "ship";
  shippingFeeCents: number;
};

export type CheckoutResult = {
  paymentMethod: string;
  paymentStatus: "unpaid" | "paid" | "pending";
  /** Set when the customer must be redirected to a provider-hosted page. */
  redirectUrl?: string;
  /** Provider-side order identifier used to validate payment capture. */
  paymentProviderOrderId?: string;
};

export interface PaymentProvider {
  id: string;
  label: string;
  /** Prepares payment for an order (or defers it, for manual). */
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
}

/* ── Default: manual / pay on collection ─────────────────────────────── */
const manualProvider: PaymentProvider = {
  id: "manual",
  label: "Pay at pickup (manual)",
  async createCheckout() {
    return { paymentMethod: "at_pickup", paymentStatus: "unpaid" };
  },
};

import Stripe from "stripe";

const stripeProvider: PaymentProvider = {
  id: "stripe",
  label: "Stripe Checkout",
  async createCheckout(input) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) throw new Error("Stripe is not configured on the server.");
    const appUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const stripe = new Stripe(secretKey, { apiVersion: "2026-11-18.endive" });
    if (!Number.isSafeInteger(input.totalCents) || input.totalCents < 1) {
      throw new Error("Stripe requires a valid order total.");
    }
    const lineItems = [
      ...input.items.map((item) => ({
        quantity: item.qty,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: item.priceCents,
          product_data: {
            name: item.name,
            description: [item.size, item.color].filter(Boolean).join(" · ") || undefined,
          },
        },
      })),
      ...(input.shippingFeeCents > 0 ? [{
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.shippingFeeCents,
          product_data: { name: "Shipping" },
        },
      }] : []),
      ...((input.taxCents ?? 0) > 0 ? [{
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.taxCents ?? 0,
          product_data: { name: "Tax" },
        },
      }] : []),
      ...((input.additionalFeeCents ?? 0) > 0 ? [{
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.additionalFeeCents ?? 0,
          product_data: { name: "Additional fee" },
        },
      }] : []),
    ];
    const checkoutTotalCents = lineItems.reduce(
      (total, item) => total + item.quantity * item.price_data.unit_amount,
      0,
    );
    if (checkoutTotalCents !== input.totalCents) {
      throw new Error("Stripe line items do not match the verified order total.");
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: input.customer.email,
      client_reference_id: input.orderNumber,
      metadata: {
        orderNumber: input.orderNumber,
        customerName: input.customer.name,
      },
      line_items: lineItems,
      success_url: `${appUrl}/checkout/success?order=${encodeURIComponent(input.orderNumber)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/checkout/cancelled?order=${encodeURIComponent(input.orderNumber)}`,
    }, { idempotencyKey: `eyc-checkout-${input.orderNumber}` });
    if (!session.url) throw new Error("Stripe did not return a Checkout URL.");
    return {
      paymentMethod: "stripe",
      paymentStatus: "pending",
      redirectUrl: session.url,
      paymentProviderOrderId: session.id,
    };
  },
};

export function getPaymentProvider(): PaymentProvider {
  const id = process.env.PAYMENT_PROVIDER ?? "manual";
  switch (id) {
    case "stripe": return stripeProvider;
    case "paypal": return paypalProvider;
    case "manual":
    default:
      return manualProvider;
  }
}
