import { describe, expect, it } from "vitest";
import {
  createPirateShipCsv,
  getPirateShipAddressIssues,
  getPirateShipEligibilityIssue,
  PIRATE_SHIP_HEADERS,
  type PirateShipOrder,
} from "@/lib/pirate-ship-export";

function order(overrides: Partial<PirateShipOrder> = {}): PirateShipOrder {
  return {
    id: 1,
    orderNumber: "EYC-1001",
    paymentStatus: "paid",
    fulfillment: "ship",
    shippingMethodId: "usps_ground",
    status: "processing",
    fulfillmentStatus: "processing",
    trackingNumber: null,
    shippingAddress: {
      recipientName: "Jordan Lee",
      addressLine1: "18 Harbor Lane",
      addressLine2: null,
      city: "Boston",
      region: "MA",
      postalCode: "02108",
      country: "United States",
    },
    ...overrides,
  };
}

describe("Pirate Ship CSV formatting", () => {
  it("uses the exact sample headers and preserves leading-zero ZIP codes", () => {
    const csv = createPirateShipCsv([order()]);
    expect(PIRATE_SHIP_HEADERS).toEqual([
      "Name",
      "Address Line 1",
      "Address Line 2",
      "City",
      "State",
      "ZIP",
      "Country",
    ]);
    expect(csv).toBe(
      "Name,Address Line 1,Address Line 2,City,State,ZIP,Country\r\n" +
      "Jordan Lee,18 Harbor Lane,,Boston,MA,02108,US\r\n",
    );
  });

  it("quotes delimiters, quotes, and newlines and neutralizes formula cells", () => {
    const csv = createPirateShipCsv([
      order({
        shippingAddress: {
          recipientName: "Élodie, \"Ellie\" O'Neil",
          addressLine1: "=2+2\nUnit 4",
          addressLine2: "Apt, #5",
          city: "Québec",
          region: "QC",
          postalCode: "H2X 1Y4",
          country: "Canada",
        },
      }),
    ]);
    expect(csv).toContain('"Élodie, ""Ellie"" O\'Neil","\'=2+2\nUnit 4","Apt, #5",Québec,QC,H2X 1Y4,CA');
  });

  it("flags missing recipient and required US address fields without replacing recipient with customer data", () => {
    expect(getPirateShipAddressIssues({
      recipientName: null,
      addressLine1: "18 Harbor Lane",
      addressLine2: null,
      city: "Boston",
      region: null,
      postalCode: null,
      country: "United States",
    })).toEqual(["Recipient name", "State", "ZIP"]);
  });
});

describe("Pirate Ship order eligibility", () => {
  const ineligibleCases: Array<[Partial<PirateShipOrder>, string]> = [
    [{ paymentStatus: "unpaid" }, "Order is not paid."],
    [{ paymentStatus: "refunded" }, "Order is not paid."],
    [{ fulfillment: "pickup" }, "Order is not shipping."],
    [{ shippingMethodId: "store_pickup" }, "Local pickup is excluded."],
    [{ status: "cancelled" }, "Order is cancelled, failed, refunded, or already shipped."],
    [{ fulfillmentStatus: "shipped" }, "Order is cancelled, failed, refunded, or already shipped."],
    [{ trackingNumber: "940011189922" }, "Tracking information is already recorded."],
  ];

  it.each(ineligibleCases)("excludes ineligible order %#", (overrides, issue) => {
    expect(getPirateShipEligibilityIssue(order(overrides))).toBe(issue);
  });

  it("allows Miami local-delivery orders in the CSV export", () => {
    expect(getPirateShipEligibilityIssue(order({ shippingMethodId: "miami_local" }))).toBeNull();
  });

  it("allows paid shipping orders that have not been shipped", () => {
    expect(getPirateShipEligibilityIssue(order())).toBeNull();
  });
});
