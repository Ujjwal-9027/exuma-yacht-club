import { afterEach, describe, expect, it, vi } from "vitest";

const stripeMocks = vi.hoisted(() => ({ createCheckoutSession: vi.fn() }));

vi.mock("stripe", () => ({
  default: class Stripe {
    checkout = { sessions: { create: stripeMocks.createCheckoutSession } };
    constructor() {}
  },
}));

import { getPaymentProvider } from "@/lib/payments";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Stripe hosted Checkout provider", () => {
  it("creates a hosted Checkout Session for the exact server-calculated USD total", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test");
    stripeMocks.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/c/pay/cs_test_123",
    });

    const result = await getPaymentProvider().createCheckout({
      orderNumber: "EYC-ORDER123",
      items: [{ name: "Cap", qty: 2, priceCents: 2500, size: "M" }],
      totalCents: 6100,
      taxCents: 300,
      additionalFeeCents: 0,
      currency: "USD",
      customer: { name: "Guest", email: "guest@example.com", phone: null },
      fulfillment: "ship",
      shippingFeeCents: 800,
    });

    const [params, options] = stripeMocks.createCheckoutSession.mock.calls[0];
    expect(params).toMatchObject({
      mode: "payment",
      customer_email: "guest@example.com",
      client_reference_id: "EYC-ORDER123",
      metadata: { orderNumber: "EYC-ORDER123" },
      success_url: "https://shop.example.test/checkout/success?order=EYC-ORDER123&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://shop.example.test/checkout/cancelled?order=EYC-ORDER123",
    });
    expect(params.line_items).toHaveLength(3);
    expect(params.line_items.reduce((total: number, item: { quantity: number; price_data: { unit_amount: number } }) => total + item.quantity * item.price_data.unit_amount, 0)).toBe(6100);
    expect(options).toEqual({ idempotencyKey: "eyc-checkout-EYC-ORDER123" });
    expect(result).toEqual({
      paymentMethod: "stripe",
      paymentStatus: "pending",
      redirectUrl: "https://checkout.stripe.com/c/pay/cs_test_123",
      paymentProviderOrderId: "cs_test_123",
    });
  });
});
