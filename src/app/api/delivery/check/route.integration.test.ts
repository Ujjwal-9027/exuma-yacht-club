import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rateLimitDb: vi.fn() }));
vi.mock("@/lib/server-utils", () => ({
  clientKey: () => "integration-test-client",
  rateLimitDb: mocks.rateLimitDb,
}));

import { POST } from "@/app/api/delivery/check/route";

const address = {
  addressLine1: "1 Test Street",
  addressLine2: null,
  city: "Miami Beach",
  region: "FL",
  postalCode: "33140",
  country: "United States",
};

function request() {
  return new Request("https://example.test/api/delivery/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address }),
  });
}

function geocodeResponse(lat: number, lng: number) {
  return {
    status: "OK",
    results: [{
      formatted_address: "1 Test Street, Miami Beach, FL 33140, USA",
      address_components: [
        { long_name: "1", short_name: "1", types: ["street_number"] },
        { long_name: "Test Street", short_name: "Test St", types: ["route"] },
        { long_name: "Miami Beach", short_name: "Miami Beach", types: ["locality"] },
        { long_name: "Florida", short_name: "FL", types: ["administrative_area_level_1"] },
        { long_name: "33140", short_name: "33140", types: ["postal_code"] },
        { long_name: "United States", short_name: "US", types: ["country"] },
      ],
      types: ["street_address"],
      geometry: {
        location: { lat, lng },
        location_type: "ROOFTOP",
      },
    }],
  };
}

describe("delivery check route with private server configuration", () => {
  beforeEach(() => {
    vi.stubEnv("MONGODB_URI", "");
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "server-test-key");
    mocks.rateLimitDb.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("calculates zero distance at the private server fixture and exposes only eligibility", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0),
    }));

    const response = await POST(request());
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

  it("returns outside-area eligibility for a geocoded destination beyond the radius", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0.1),
    }));

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.eligibleForFreeDelivery).toBe(false);
    expect(body.deliveryAvailable).toBe(false);
    expect(body.deliveryFee).toBeNull();
  });
});
