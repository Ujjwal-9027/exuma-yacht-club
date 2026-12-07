import { afterEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/db/schema";
import { buildTransactionalOrderEmail } from "@/lib/transactional-email";

const order: Order = {
  id: 21,
  orderNumber: "EYC-TRACK123",
  customerName: "Customer Example",
  email: "customer@example.com",
  phone: null,
  fulfillment: "ship",
  shippingAddress: {
    addressLine1: "1 Marina Way",
    addressLine2: null,
    city: "George Town",
    region: null,
    postalCode: null,
    country: "The Bahamas",
  },
  shippingCarrier: "UPS",
  trackingNumber: "1Z 123",
  trackingUrl: null,
  notes: null,
  items: [],
  subtotalCents: 5000,
  totalCents: 5000,
  currency: "USD",
  status: "shipped",
  paymentMethod: "stripe",
  paymentStatus: "paid",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("transactional shipment email", () => {
  it("includes carrier, tracking number, and the clickable carrier link", () => {
    const email = buildTransactionalOrderEmail(order, "shipped");

    expect(email.html).toContain("Carrier: UPS");
    expect(email.html).toContain("Tracking: 1Z 123");
    expect(email.html).toContain(
      'href="https://www.ups.com/track?tracknum=1Z%20123"',
    );
    expect(email.html).toContain("Track Your Shipment");
    expect(email.text).toContain("Carrier: UPS");
    expect(email.text).toContain("Tracking: 1Z 123");
    expect(email.text).toContain(
      "Track your shipment: https://www.ups.com/track?tracknum=1Z%20123",
    );
  });

  it("omits unavailable tracking details without breaking the delivery email", () => {
    const email = buildTransactionalOrderEmail(
      { ...order, shippingCarrier: null, trackingNumber: null },
      "shipped",
    );

    expect(email.html).toContain("Delivery details");
    expect(email.html).not.toContain("Track Your Shipment");
    expect(email.text).not.toContain("Tracking:");
  });

  it("uses the branded confirmation layout for admin order notifications", () => {
    const adminOrder = {
      ...order,
      notes: "Leave the package at the dock.",
      paymentReference: "payment-123",
    };
    const dashboardUrl = "https://example.com/admin/orders/21";
    const email = buildTransactionalOrderEmail(
      adminOrder,
      "pending",
      undefined,
      dashboardUrl,
    );

    expect(email.subject).toBe(
      "New Shop Order EYC-TRACK123 — Exuma Yacht Club",
    );
    expect(email.html).toContain("New shop order received");
    expect(email.html).toContain("Order items");
    expect(email.html).toContain(
      `href="${dashboardUrl}"`,
    );
    expect(email.html).toContain("Leave the package at the dock.");
    expect(email.text).toContain("Payment reference: payment-123");
    expect(email.text).toContain("Order notes: Leave the package at the dock.");
    expect(email.text).toContain(
      `View this order in the admin dashboard: ${dashboardUrl}`,
    );
  });

  it("uses public absolute URLs for uploaded images instead of localhost paths", () => {
    vi.stubEnv("SITE_URL", "https://www.exumayachtclub.in");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.exumayachtclub.in");
    vi.stubEnv("NODE_ENV", "production");
    const email = buildTransactionalOrderEmail(
      {
        ...order,
        items: [
          {
            slug: "eyc-cap",
            name: "EYC Cap",
            priceCents: 2500,
            qty: 1,
            image: "/api/products/images/main-id",
          },
          {
            slug: "eyc-shirt",
            name: "EYC Shirt",
            priceCents: 3000,
            qty: 1,
            image: "http://localhost:3000/api/products/images/localhost-id",
          },
        ],
      },
      "pending",
    );

    expect(email.html).toContain(
      'src="https://www.exumayachtclub.in/api/products/images/main-id"',
    );
    expect(email.html).toContain(
      'src="https://www.exumayachtclub.in/api/products/images/localhost-id"',
    );
    expect(email.html).not.toContain('src="http://localhost');
  });
});
