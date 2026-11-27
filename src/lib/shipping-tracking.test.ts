import { describe, expect, it } from "vitest";
import { getCarrierTrackingUrl } from "@/lib/shipping-tracking";

describe("carrier tracking URLs", () => {
  it.each([
    ["USPS", "https://tools.usps.com/go/TrackConfirmAction?tLabels=9400%201234"],
    ["UPS", "https://www.ups.com/track?tracknum=9400%201234"],
    ["FedEx", "https://www.fedex.com/fedextrack/?trknbr=9400%201234"],
    ["DHL", "https://www.dhl.com/us-en/home/tracking.html?tracking-id=9400%201234"],
  ])("builds a tracking URL for %s", (carrier, expectedUrl) => {
    expect(getCarrierTrackingUrl(carrier, "9400 1234")).toBe(expectedUrl);
  });

  it("prefers a valid supplied URL and omits unavailable or unsafe carrier links", () => {
    expect(
      getCarrierTrackingUrl("Other", "123", "https://carrier.example/track/123"),
    ).toBe("https://carrier.example/track/123");
    expect(getCarrierTrackingUrl("Other", "123")).toBeNull();
    expect(getCarrierTrackingUrl("UPS", "", "javascript:alert(1)")).toBeNull();
  });
});
