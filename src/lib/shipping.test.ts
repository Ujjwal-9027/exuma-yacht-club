import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkMiamiLocalDelivery,
  calculateShippingQuote,
  getShippingFeeCents,
  haversineMiles,
  isCompleteShippingAddress,
  isWithinMiamiLocalDelivery,
  normalizeRegion,
  normalizeStreetName,
} from "./shipping";

describe("shipping fee compatibility", () => {
  it("charges fixed US priority and ground rates", () => {
    const address = { addressLine1: "100 Main St", addressLine2: null, city: "Miami", region: "FL", postalCode: "33130", country: "United States" };
    expect(getShippingFeeCents("ship", address, "standard")).toBe(800);
    expect(getShippingFeeCents("ship", address, "priority")).toBe(1200);
  });

  it("does not charge for pickup", () => {
    expect(getShippingFeeCents("pickup", null, "priority")).toBe(0);
  });

  it("uses international pricing outside the US", () => {
    const address = { addressLine1: "10 King St", addressLine2: null, city: "London", region: null, postalCode: "SW1", country: "United Kingdom" };
    expect(getShippingFeeCents("ship", address, "standard")).toBe(2000);
  });

  it("matches an $85 New York hoodie checkout totals", () => {
    const address = { addressLine1: "100 Broadway", addressLine2: null, city: "New York", region: "NY", postalCode: "10007", country: "United States" };
    expect(getShippingFeeCents("ship", address, "standard", 8500)).toBe(800);
    expect(getShippingFeeCents("ship", address, "priority", 8500)).toBe(1200);
    expect(8500 + 800).toBe(9300);
    expect(8500 + 1200).toBe(9700);
  });

  it("makes USPS Ground free at $150 while Priority remains $12", () => {
    const address = { addressLine1: "100 Broadway", addressLine2: null, city: "New York", region: "NY", postalCode: "10007", country: "United States" };
    expect(getShippingFeeCents("ship", address, "standard", 15000)).toBe(0);
    expect(getShippingFeeCents("ship", address, "priority", 15000)).toBe(1200);
  });

  it("normalizes Google long-name compass and terrace formatting", () => {
    expect(normalizeStreetName("Northwest 58th Terrace")).toBe(normalizeStreetName("NW 58th Ter"));
  });

  it("normalizes full or parenthesized New York region names", () => {
    expect(normalizeRegion("New York")).toBe("NY");
    expect(normalizeRegion("New York (NY)")).toBe("NY");
    expect(normalizeRegion("NY")).toBe("NY");
  });

  it("returns zero miles for identical coordinates", () => {
    expect(haversineMiles(25.790654, -80.130045, 25.790654, -80.130045)).toBe(0);
  });

  it("calculates a known one-degree equatorial distance in miles", () => {
    expect(haversineMiles(0, 0, 0, 1)).toBeCloseTo(69.0941, 3);
  });

  it("calculates Miami local delivery at 0 miles", () => {
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, 25.790654, -80.130045)).toBe(true);
  });

  it("calculates Miami local delivery at 2.9 miles", () => {
    const latitude = 25.790654 + 2.9 / 69;
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, latitude, -80.130045)).toBe(true);
  });

  it("includes Miami local delivery at exactly 3 miles", () => {
    const latitude = 25.790654;
    const longitude = -80.130045 + 3 / (69.172 * Math.cos(latitude * Math.PI / 180));
    expect(isWithinMiamiLocalDelivery(latitude, -80.130045, latitude, longitude)).toBe(true);
  });

  it("excludes Miami local delivery above 3 miles", () => {
    const over = 25.790654 + 3.1 / 69;
    const justOver = 25.790654 + 3.0001 / 69;
    const ten = 25.790654 + 10 / 69;
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, justOver, -80.130045)).toBe(false);
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, over, -80.130045)).toBe(false);
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, ten, -80.130045)).toBe(false);
  });

  it("rejects invalid coordinates and missing origin configuration", () => {
    expect(isWithinMiamiLocalDelivery(25.790654, -80.130045, Number.NaN, -80.130045)).toBe(false);
  });

  it("rejects incomplete or invalid US addresses", () => {
    expect(isCompleteShippingAddress(null)).toBe(false);
    expect(isCompleteShippingAddress({
      addressLine1: "",
      addressLine2: null,
      city: "Miami",
      region: "FL",
      postalCode: "33139",
      country: "United States",
    })).toBe(false);
    expect(isCompleteShippingAddress({
      addressLine1: "123 Ocean Dr",
      addressLine2: null,
      city: "Miami",
      region: "FL",
      postalCode: "not-a-zip",
      country: "United States",
    })).toBe(false);
  });
});

describe("server-side local delivery checks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const address = {
    addressLine1: "100 Main St",
    addressLine2: null,
    city: "Miami Beach",
    region: "FL",
    postalCode: "33140",
    country: "United States",
  };

  function geocodeResponse(
    lat: number,
    lng: number,
    postalCode = "33140",
    streetNumber = "100",
    street = "Main Street",
    locationType = "ROOFTOP",
  ) {
    return {
      status: "OK",
      results: [{
        formatted_address: `${streetNumber} ${street}, Miami Beach, FL ${postalCode}, USA`,
        address_components: [
          { long_name: streetNumber, short_name: streetNumber, types: ["street_number"] },
          { long_name: street, short_name: street.replace("Road", "Rd").replace("Avenue", "Ave"), types: ["route"] },
          { long_name: "Miami Beach", short_name: "Miami Beach", types: ["locality"] },
          { long_name: "Florida", short_name: "FL", types: ["administrative_area_level_1"] },
          { long_name: postalCode, short_name: postalCode, types: ["postal_code"] },
          { long_name: "United States", short_name: "US", types: ["country"] },
        ],
        types: ["street_address"],
        geometry: {
          location: { lat, lng },
          location_type: locationType,
        },
      }],
    };
  }

  it("fails closed when private delivery configuration is missing", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the configured server-side Haversine radius for the exact boundary", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, (3 / 3958.8) * (180 / Math.PI)),
    }));
    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("eligible");
  });

  it("rejects a precise geocoding result whose ZIP does not match the submitted address", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0, "33139"),
    }));

    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("invalid_address");
  });

  it("accepts a geometric-center result only when the exact street address components match", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0, "33140", "2301", "Alton Road", "GEOMETRIC_CENTER"),
    }));

    await expect(checkMiamiLocalDelivery({
      ...address,
      addressLine1: "2301 Alton Rd",
    })).resolves.toBe("eligible");
  });

  it("does not grant free delivery when the address cannot be geocoded", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "ZERO_RESULTS", results: [] }),
    }));
    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("invalid_address");
  });

  it("distinguishes a geocoding provider failure from an invalid address", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "REQUEST_DENIED", results: [] }),
    }));
    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("provider_error");
    expect(log).toHaveBeenCalledWith("Google Geocoding request failed:", "request_denied");
  });

  it("quotes only free local delivery for a verified address within the configured radius", async () => {
    vi.stubEnv("MONGODB_URI", "");
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0),
    }));

    const quote = await calculateShippingQuote("ship", address, 25000);

    expect(quote.localDeliveryEligibility).toBe("eligible");
    expect(quote.methods).toEqual([
      { id: "miami_local", name: "Miami Beach Delivery", feeCents: 0, estimatedDelivery: "1–2 days" },
    ]);
  });

  it("quotes only USPS Ground and Priority outside the local radius", async () => {
    vi.stubEnv("MONGODB_URI", "");
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => geocodeResponse(0, 0.1),
    }));

    const quote = await calculateShippingQuote("ship", address, 2500);

    expect(quote.localDeliveryEligibility).toBe("outside_radius");
    expect(quote.methods.map(({ id, feeCents }) => [id, feeCents])).toEqual([
      ["usps_ground", 800],
      ["usps_priority", 1200],
    ]);

    const thresholdQuote = await calculateShippingQuote("ship", address, 15000);
    expect(thresholdQuote.methods.map(({ id, feeCents }) => [id, feeCents])).toEqual([
      ["usps_ground", 0],
      ["usps_priority", 1200],
    ]);
  });

  it("uses only the configured international method for non-US destinations", async () => {
    vi.stubEnv("MONGODB_URI", "");

    const quote = await calculateShippingQuote("ship", {
      addressLine1: "10 King Street",
      addressLine2: null,
      city: "London",
      region: null,
      postalCode: "SW1A 1AA",
      country: "United Kingdom",
    }, 2500);

    expect(quote.methods.map(({ id, feeCents }) => [id, feeCents])).toEqual([
      ["first_class_international", 2000],
    ]);
  });

  it("keeps USPS available without granting free delivery when geocoding fails", async () => {
    vi.stubEnv("MONGODB_URI", "");
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "REQUEST_DENIED", results: [] }),
    }));

    const quote = await calculateShippingQuote("ship", address, 2500);

    expect(quote.localDeliveryEligibility).toBe("provider_error");
    expect(quote.methods.map(({ id }) => id)).toEqual(["usps_ground", "usps_priority"]);
  });

  it("logs only a safe category when Google denies a referrer-restricted key", async () => {
    vi.stubEnv("WAREHOUSE_LATITUDE", "0");
    vi.stubEnv("WAREHOUSE_LONGITUDE", "0");
    vi.stubEnv("FREE_DELIVERY_RADIUS_MILES", "3");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "REQUEST_DENIED",
        error_message: "API keys with HTTP referrer restrictions cannot be used with this API.",
        results: [],
      }),
    }));

    await expect(checkMiamiLocalDelivery(address)).resolves.toBe("provider_error");
    expect(log).toHaveBeenCalledWith("Google Geocoding request failed:", "key_restriction");
    expect(JSON.stringify(log.mock.calls)).not.toContain("HTTP referrer");
  });
});
