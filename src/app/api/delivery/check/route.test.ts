import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  calculateShippingQuote: vi.fn(),
  isCompleteShippingAddress: vi.fn(),
  rateLimitDb: vi.fn(),
}));

vi.mock("@/lib/shipping", () => ({
  calculateShippingQuote: mocks.calculateShippingQuote,
  isCompleteShippingAddress: mocks.isCompleteShippingAddress,
}));
vi.mock("@/lib/server-utils", () => ({
  clientKey: () => "test-client",
  rateLimitDb: mocks.rateLimitDb,
}));

import { POST } from "@/app/api/delivery/check/route";

const address = {
  addressLine1: "100 Main St",
  addressLine2: null,
  city: "Miami Beach",
  region: "FL",
  postalCode: "33140",
  country: "United States",
};

function request(body: unknown) {
  return new Request("https://example.test/api/delivery/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/delivery/check", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    mocks.rateLimitDb.mockResolvedValue(true);
    mocks.isCompleteShippingAddress.mockReturnValue(true);
    mocks.calculateShippingQuote.mockResolvedValue({
      methods: [{ id: "miami_local", feeCents: 0 }],
      localDeliveryEligibility: "eligible",
    });
  });

  it("returns only customer-facing eligibility fields for the free boundary", async () => {
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      eligibleForFreeDelivery: true,
      deliveryFee: 0,
      deliveryAvailable: true,
      customerMessage: "Great news! Your address qualifies for FREE local delivery.",
    });
    expect(Object.keys(body).sort()).toEqual([
      "customerMessage",
      "deliveryAvailable",
      "deliveryFee",
      "eligibleForFreeDelivery",
    ]);
  });

  it("does not imply free delivery outside the radius when no fee is configured", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      methods: [],
      localDeliveryEligibility: "outside_radius",
    });
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(body.deliveryFee).toBeNull();
    expect(body.deliveryAvailable).toBe(false);
    expect(body.customerMessage).toBe(
      "Your address is outside the complimentary local delivery area. USPS shipping options are available below.",
    );
  });

  it("does not offer paid local delivery outside the free radius", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      methods: [{ id: "miami_local", feeCents: 750 }],
      localDeliveryEligibility: "outside_radius",
    });
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(body).toMatchObject({
      eligibleForFreeDelivery: false,
      deliveryFee: null,
      deliveryAvailable: false,
    });
  });

  it("reports missing server configuration without granting delivery", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      methods: [],
      localDeliveryEligibility: "not_configured",
    });
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(body.deliveryFee).toBeNull();
    expect(body.customerMessage).toBe(
      "Local delivery is not configured. Please contact us for delivery options.",
    );
  });

  it("fails closed when the delivery address cannot be verified", async () => {
    mocks.calculateShippingQuote.mockResolvedValue({
      methods: [],
      localDeliveryEligibility: "invalid_address",
    });
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(body.customerMessage).toBe(
      "We couldn't verify your delivery address. Please check the details and try again.",
    );
  });

  it("rejects incomplete addresses without calculating eligibility", async () => {
    mocks.isCompleteShippingAddress.mockReturnValue(false);
    const response = await POST(request({ address: { ...address, postalCode: "" } }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(body.customerMessage).toBe(
      "We couldn't verify your delivery address. Please check the details and try again.",
    );
    expect(mocks.calculateShippingQuote).not.toHaveBeenCalled();
  });

  it("fails closed with a generic response when a delivery provider fails", async () => {
    mocks.calculateShippingQuote.mockRejectedValue(new Error("provider details"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(JSON.stringify(body)).not.toContain("provider details");
    expect(body.customerMessage).toBe(
      "Local delivery checks are temporarily unavailable. Please try again.",
    );
    log.mockRestore();
  });

  it("rate limits repeated checks without calculating a quote", async () => {
    mocks.rateLimitDb.mockResolvedValue(false);
    const response = await POST(request({ address }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(mocks.calculateShippingQuote).not.toHaveBeenCalled();
  });
});
