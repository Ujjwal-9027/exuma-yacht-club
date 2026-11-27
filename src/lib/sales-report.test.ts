import { describe, expect, it } from "vitest";
import type { Order } from "@/db/schema";
import {
  calculateSalesReport,
  createReportingRange,
  getCurrentWeek,
  getLatestCompletedWeek,
  zonedWallTimeToUtc,
} from "./sales-report";

function order(overrides: Partial<Order>): Order {
  return {
    id: 1,
    orderNumber: "EYC-TEST1",
    customerName: "Test",
    email: "test@example.com",
    phone: null,
    fulfillment: "pickup",
    notes: null,
    items: [],
    subtotalCents: 0,
    totalCents: 0,
    currency: "USD",
    status: "pending",
    paymentMethod: "stripe",
    paymentStatus: "paid",
    createdAt: new Date("2026-11-20T12:00:00Z"),
    ...overrides,
  };
}

describe("sales report date boundaries", () => {
  it("uses Friday 00:00 Eastern as the reporting boundary", () => {
    const range = createReportingRange("2026-11-20", "2026-11-26");
    expect(range.start.toISOString()).toBe("2026-11-20T05:00:00.000Z");
    expect(range.endExclusive.toISOString()).toBe("2026-11-27T05:00:00.000Z");
  });

  it("handles the spring and fall daylight saving boundaries", () => {
    expect(zonedWallTimeToUtc("2026-03-06").toISOString()).toBe("2026-03-06T05:00:00.000Z");
    expect(zonedWallTimeToUtc("2026-03-09").toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(zonedWallTimeToUtc("2026-11-02").toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });

  it("defaults to the latest completed Friday through Thursday period", () => {
    const range = getLatestCompletedWeek(new Date("2026-11-27T11:00:00Z"));
    expect(range.startKey).toBe("2026-11-20");
    expect(range.endKey).toBe("2026-11-26");
  });

  it("builds a current week from Friday through Thursday", () => {
    const range = getCurrentWeek(new Date("2026-11-25T16:00:00Z"));
    expect(range.startKey).toBe("2026-11-20");
    expect(range.endKey).toBe("2026-11-26");
  });
});

describe("sales report calculation", () => {
  const range = createReportingRange("2026-11-20", "2026-11-26");

  it("matches the supplied November 20-26 fixture without hardcoding production values", () => {
    const fixture = [
      order({
        id: 1,
        orderNumber: "EYC-A",
        paymentDate: new Date("2026-11-20T15:00:00Z"),
        amountPaidCents: 22000,
        subtotalCents: 22000,
        shippingFeeCents: 0,
        taxCents: 0,
        discountCents: 0,
        items: [{ slug: "shirt", name: "Anchor Shirt", priceCents: 11000, qty: 2, size: "L" }],
      }),
      order({
        id: 2,
        orderNumber: "EYC-B",
        paymentDate: new Date("2026-11-22T17:00:00Z"),
        amountPaidCents: 36000,
        subtotalCents: 36000,
        shippingFeeCents: 0,
        taxCents: 0,
        discountCents: 0,
        items: [
          { slug: "hat", name: "EYC Hat", priceCents: 12000, qty: 3, color: "Navy" },
        ],
      }),
      order({
        id: 3,
        orderNumber: "EYC-C",
        paymentDate: new Date("2026-11-20T17:00:00Z"),
        amountPaidCents: 0,
        subtotalCents: 0,
        shippingFeeCents: 0,
        taxCents: 0,
        discountCents: 0,
        items: [{ slug: "free-item", name: "Additional unit", priceCents: 0, qty: 6 }],
      }),
    ];


    const report = calculateSalesReport(range, fixture);
    expect(report.paidOrders).toBe(3);
    expect(report.unitsSold).toBe(11);
    expect(report.productSalesCents).toBe(58000);
    expect(report.shippingCents).toBe(0);
    expect(report.grossPaymentsCents).toBe(58000);
    expect(report.daily.find((row) => row.dateKey === "2026-11-20")?.totalCents).toBe(22000);
    expect(report.daily.find((row) => row.dateKey === "2026-11-22")?.totalCents).toBe(36000);
    expect(report.daily.filter((row) => !["2026-11-20", "2026-11-22"].includes(row.dateKey)).every((row) => row.totalCents === 0)).toBe(true);
  });

  it("returns every day with zero sales for an empty period", () => {
    const report = calculateSalesReport(range, []);
    expect(report.daily).toHaveLength(7);
    expect(report.daily.every((row) => row.orders === 0 && row.totalCents === 0)).toBe(true);
  });

  it("excludes unpaid and failed orders and does not count duplicate payment records twice", () => {
    const unpaid = order({ orderNumber: "EYC-U", paymentStatus: "unpaid", amountPaidCents: 9999, paymentDate: new Date("2026-11-21T15:00:00Z") });
    const paid = order({ orderNumber: "EYC-P", amountPaidCents: 2500, paymentDate: new Date("2026-11-21T15:00:00Z") });
    const duplicateWebhookOrder = { ...paid, id: paid.id };
    const report = calculateSalesReport(range, [unpaid, paid, duplicateWebhookOrder]);
    expect(report.paidOrders).toBe(1);
    expect(report.grossPaymentsCents).toBe(2500);
  });

  it("uses historical item prices and records partial and full refunds", () => {
    const partial = order({
      orderNumber: "EYC-PARTIAL",
      paymentStatus: "partially_refunded",
      paymentDate: new Date("2026-11-21T15:00:00Z"),
      amountPaidCents: 5000,
      refundCents: 1000,
      refundedAt: new Date("2026-11-23T15:00:00Z"),
      shippingFeeCents: 500,
      taxCents: 300,
      discountCents: 200,
      items: [{ slug: "deleted-item", name: "Renamed historical name", priceCents: 4400, qty: 1 }],
    });
    const report = calculateSalesReport(range, [partial]);
    expect(report.refundsOnPeriodOrdersCents).toBe(1000);
    expect(report.netCollectedCents).toBe(4000);
    expect(report.products[0].name).toBe("Renamed historical name");
  });

  it("separates refunds on older orders processed during the reporting period", () => {
    const paid = order({ orderNumber: "EYC-OLD", paymentDate: new Date("2026-11-21T15:00:00Z"), amountPaidCents: 5000 });
    const olderRefund = order({
      orderNumber: "EYC-OLD",
      paymentDate: new Date("2026-10-15T15:00:00Z"),
      refundCents: 750,
      refundedAt: new Date("2026-11-23T15:00:00Z"),
      paymentStatus: "refunded",
    });
    const report = calculateSalesReport(range, [paid], [olderRefund]);
    expect(report.refundsOlderOrdersCents).toBe(750);
    expect(report.netCollectedCents).toBe(4250);
  });
});
