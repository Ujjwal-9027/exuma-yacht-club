/**
 * PAYMENT GATEWAY ADAPTER
 * ────────────────────────────────────────────────────────────────────────
 * The store talks to payments ONLY through the PaymentProvider interface.
 * The default provider is "manual": the order is recorded as pay-at-pickup
 * and no online payment is taken. To enable a real gateway, implement the
 * interface below and select it via the PAYMENT_PROVIDER env var.
 *
 * Hosted gateways are selected server-side using PAYMENT_PROVIDER.
 */

import { paypalProvider } from "@/lib/payments/paypal";

export type CheckoutInput = {
  orderNumber: string;
  items: { name: string; qty: number; priceCents: number; size?: string | null; color?: string | null }[];
  totalCents: number;
  currency: string;
  customer: { name: string; email: string; phone: string | null };
  fulfillment: "pickup" | "ship";
  shippingFeeCents: number;
};

export type CheckoutResult = {
  paymentMethod: string;
  paymentStatus: "unpaid" | "paid" | "pending";
  /** Set when the customer must be redirected to a hosted checkout page. */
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
    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: input.customer.email,
      client_reference_id: input.orderNumber,
      metadata: {
        orderNumber: input.orderNumber,
        customerName: input.customer.name,
      },
      line_items: [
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
        ...(input.fulfillment === "ship" && input.shippingFeeCents > 0
          ? [{
              quantity: 1,
              price_data: {
                currency: input.currency.toLowerCase(),
                unit_amount: input.shippingFeeCents,
                product_data: { name: "Shipping" },
              },
            }]
          : []),
      ],
      success_url: `${appUrl}/order/${encodeURIComponent(input.orderNumber)}?payment=success`,
      cancel_url: `${appUrl}/checkout?payment=cancelled`,
    });
    if (!session.url) throw new Error("Stripe did not return a Checkout URL.");
    return { paymentMethod: "stripe", paymentStatus: "pending", redirectUrl: session.url };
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
