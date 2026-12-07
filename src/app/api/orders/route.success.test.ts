import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@/db/schema";
import { hasOrderAccess, orderAccessCookieName } from "@/lib/order-access";

const mocks = vi.hoisted(() => ({
  getProductsBySlugs: vi.fn(),
  reserveProductStock: vi.fn(),
  releaseProductStock: vi.fn(),
  createOrder: vi.fn(),
  getSiteSettings: vi.fn(),
  calculateShippingQuote: vi.fn(),
  createCheckout: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    getProductsBySlugs: mocks.getProductsBySlugs,
    reserveProductStock: mocks.reserveProductStock,
    releaseProductStock: mocks.releaseProductStock,
    createOrder: mocks.createOrder,
    getSiteSettings: mocks.getSiteSettings,
  },
}));
vi.mock("@/lib/server-utils", () => ({
  EMAIL_RE: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  clean: (value: unknown, maxLength: number) =>
    typeof value === "string" ? value.trim().slice(0, maxLength) : "",
  clientKey: () => "test-client",
  rateLimitDb: async () => true,
}));
vi.mock("@/lib/payments", () => ({
  getPaymentProvider: () => ({ createCheckout: mocks.createCheckout }),
}));
vi.mock("@/lib/shipping", () => ({
  calculateShippingQuote: mocks.calculateShippingQuote,
  isCompleteShippingAddress: (address: {
    addressLine1: string;
    city: string;
    country: string;
    region: string | null;
    postalCode: string | null;
  } | null) => Boolean(
    address?.addressLine1 &&
    address.city &&
    address.country &&
    (!["us", "usa", "united states", "united states of america"].includes(address.country.toLowerCase()) ||
      (address.region && address.postalCode && /^\d{5}(?:-\d{4})?$/.test(address.postalCode))),
  ),
  normalizeCountry: (country: string) =>
    ["us", "usa", "united states", "united states of america"].includes(country.trim().toLowerCase())
      ? "US"
      : country.trim().slice(0, 2).toUpperCase(),
}));
vi.mock("@/lib/notifications", () => ({
  notifyNewOrder: async () => undefined,
  sendOrderConfirmationToCustomer: async () => undefined,
}));
vi.mock("@/lib/product-utils", () => ({
  findProductVariant: () => null,
  getCurrentPriceCents: (product: Product) => product.priceCents,
  getMainProductImage: (product: Product) =>
    product.images?.find((image) => image.isMain) ?? product.images?.[0] ?? null,
}));

import { POST } from "@/app/api/orders/route";

const product: Product = {
  id: 3,
  slug: "eyc-cap",
  name: "EYC Cap",
  tagline: "",
  description: "",
  category: "Apparel",
  priceCents: 2500,
  currency: "USD",
  image: "/cap.jpg",
  imageAlt: "Cap",
  sizes: [],
  colors: [],
  active: true,
  sortOrder: 0,
  createdAt: new Date(),
};

describe("POST orders customer credential", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSiteSettings.mockResolvedValue({ shipping: { pickupAddress: "Queen's Highway, George Town, The Bahamas" } });
    mocks.getProductsBySlugs.mockResolvedValue([product]);
    mocks.reserveProductStock.mockResolvedValue(true);
    mocks.calculateShippingQuote.mockImplementation(async (fulfillment: "pickup" | "ship") => ({
      fulfillment,
      methods: fulfillment === "pickup"
        ? [{ id: "store_pickup", name: "Store Pickup", feeCents: 0, estimatedDelivery: "Ready for collection" }]
        : [],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
    }));
    mocks.createCheckout.mockResolvedValue({ paymentMethod: "at_pickup", paymentStatus: "unpaid" });
    mocks.createOrder.mockImplementation(async (input) => ({
      ...input,
      id: 1,
      createdAt: new Date(),
    }));
  });

  it("sets an HttpOnly customer credential without returning the token in JSON", async () => {
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        fulfillment: "pickup",
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const body = await response.json();
    const savedOrder = mocks.createOrder.mock.calls[0][0];
    const cookie = response.cookies.get(orderAccessCookieName(body.orderNumber));

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(JSON.stringify(body)).not.toContain(cookie?.value);
    expect(cookie?.httpOnly).toBe(true);
    expect(hasOrderAccess(savedOrder, cookie?.value, false)).toBe(true);
  });

  it("snapshots the main product gallery image on the order item", async () => {
    const productWithGallery: Product = {
      ...product,
      image: "/legacy-cap.jpg",
      images: [
        { id: "gallery-1", url: "/api/products/images/main", alt: "Main cap", order: 0, isMain: true },
        { id: "gallery-2", url: "/api/products/images/alternate", alt: "Alternate cap", order: 1, isMain: false },
      ],
    };
    mocks.getProductsBySlugs.mockResolvedValue([productWithGallery]);
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        fulfillment: "pickup",
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    await POST(request);

    expect(mocks.createOrder.mock.calls[0][0].items[0].image).toBe(
      "/api/products/images/main",
    );
  });

  it("recalculates the delivery fee and payment total instead of trusting client values", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "usps_ground", name: "USPS Ground", feeCents: 800, estimatedDelivery: "3-5 business days" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "New York",
          region: "NY",
          postalCode: "10007",
          country: "United States",
        },
        shippingMethodId: "usps_ground",
        shippingFeeCents: 0,
        freeDeliveryEligible: true,
        deliveryFee: 0,
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const savedOrder = mocks.createOrder.mock.calls.at(-1)?.[0];
    const paymentInput = mocks.createCheckout.mock.calls.at(-1)?.[0];

    expect(response.status).toBe(200);
    expect(savedOrder.shippingAddress).toEqual(expect.objectContaining({
      recipientName: "Shipping Recipient",
      addressLine1: "100 Main St",
    }));
    expect(savedOrder.shippingFeeCents).toBe(800);
    expect(savedOrder.freeDeliveryEligible).toBe(false);
    expect(savedOrder.totalCents).toBe(3300);
    expect(paymentInput.totalCents).toBe(3300);
  });

  it("rejects shipping orders without a separate shipping recipient name", async () => {
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Billing Customer",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "Miami Beach",
          region: "FL",
          postalCode: "33140",
          country: "United States",
        },
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toContain("shipping recipient");
    expect(mocks.createCheckout).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("revalidates free local delivery before creating the payment session", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "miami_local", name: "Miami Beach Delivery", feeCents: 0, estimatedDelivery: "1-2 days" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "eligible",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "Miami Beach",
          region: "FL",
          postalCode: "33140",
          country: "United States",
        },
        shippingMethodId: "miami_local",
        shippingFeeCents: 800,
        freeDeliveryEligible: false,
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const savedOrder = mocks.createOrder.mock.calls.at(-1)?.[0];
    const paymentInput = mocks.createCheckout.mock.calls.at(-1)?.[0];

    expect(response.status).toBe(200);
    expect(mocks.calculateShippingQuote).toHaveBeenLastCalledWith(
      "ship",
      expect.objectContaining({ addressLine1: "100 Main St", postalCode: "33140" }),
      2500,
      0,
    );
    expect(savedOrder.shippingFeeCents).toBe(0);
    expect(savedOrder.freeDeliveryEligible).toBe(true);
    expect(savedOrder.totalCents).toBe(2500);
    expect(paymentInput.shippingFeeCents).toBe(0);
    expect(paymentInput.totalCents).toBe(2500);
  });

  it("rejects a client-selected local method when the latest server quote excludes it", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "usps_ground", name: "USPS Ground", feeCents: 800, estimatedDelivery: "3-5 business days" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "outside_radius",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "Miami Beach",
          region: "FL",
          postalCode: "33140",
          country: "United States",
        },
        shippingMethodId: "miami_local",
        shippingFeeCents: 0,
        freeDeliveryEligible: true,
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("automatically selects the free local method when the client omits a selection", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "miami_local", name: "Miami Beach Delivery", feeCents: 0, estimatedDelivery: "1-2 days" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "eligible",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "Miami Beach",
          region: "FL",
          postalCode: "33140",
          country: "United States",
        },
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const savedOrder = mocks.createOrder.mock.calls.at(-1)?.[0];
    const paymentInput = mocks.createCheckout.mock.calls.at(-1)?.[0];

    expect(response.status).toBe(200);
    expect(savedOrder.shippingMethodId).toBe("miami_local");
    expect(savedOrder.shippingFeeCents).toBe(0);
    expect(paymentInput.totalCents).toBe(2500);
  });

  it("rejects USPS when the current address qualifies for free local delivery", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "miami_local", name: "Miami Beach Delivery", feeCents: 0, estimatedDelivery: "1-2 days" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "eligible",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "3055550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "100 Main St",
          addressLine2: "",
          city: "Miami Beach",
          region: "FL",
          postalCode: "33140",
          country: "United States",
        },
        shippingMethodId: "usps_ground",
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("uses the configured international method and its server-side fee", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [{ id: "first_class_international", name: "Configured International", feeCents: 2400, estimatedDelivery: "2-4 weeks" }],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "outside_radius",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "5550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "10 King Street",
          addressLine2: "",
          city: "London",
          region: "",
          postalCode: "SW1A 1AA",
          country: "United Kingdom",
        },
        shippingMethodId: "first_class_international",
        shippingFeeCents: 0,
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);
    const savedOrder = mocks.createOrder.mock.calls.at(-1)?.[0];
    const paymentInput = mocks.createCheckout.mock.calls.at(-1)?.[0];

    expect(response.status).toBe(200);
    expect(savedOrder.shippingFeeCents).toBe(2400);
    expect(savedOrder.totalCents).toBe(4900);
    expect(paymentInput.totalCents).toBe(4900);
  });

  it("rejects international checkout when no international method is configured", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      fulfillment: "ship",
      methods: [],
      taxCents: 0,
      additionalFeeCents: 0,
      subtotalCents: 2500,
      localDeliveryEligibility: "outside_radius",
    });
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Customer Name",
        email: "customer@example.com",
        phone: "5550100",
        fulfillment: "ship",
        shippingAddress: {
          recipientName: "Shipping Recipient",
          addressLine1: "10 King Street",
          addressLine2: "",
          city: "London",
          region: "",
          postalCode: "SW1A 1AA",
          country: "United Kingdom",
        },
        shippingMethodId: "first_class_international",
        items: [{ slug: product.slug, qty: 1 }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });
});