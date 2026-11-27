import { describe, expect, it } from "vitest";
import type { Order } from "@/db/schema";
import { calculateSalesReport, createReportingRange } from "./sales-report";
import { createSalesReportPdf } from "./sales-report-pdf";

function order(index: number): Order {
  return {
    id: index,
    orderNumber: `EYC-PDF-${index}`,
    customerName: "Test Customer",
    email: "excluded@example.com",
    phone: null,
    fulfillment: "pickup",
    notes: null,
    items: [{ slug: `item-${index}`, name: `Product ${index}`, priceCents: 1000, qty: 1 }],
    subtotalCents: 1000,
    totalCents: 1000,
    amountPaidCents: 1000,
    shippingFeeCents: 0,
    taxCents: 0,
    discountCents: 0,
    currency: "USD",
    status: "pending",
    paymentMethod: "stripe",
    paymentStatus: "paid",
    paymentDate: new Date("2026-11-21T15:00:00Z"),
    createdAt: new Date("2026-11-21T14:00:00Z"),
  };
}

describe("sales report PDF", () => {
  it("creates a real PDF document", () => {
    const range = createReportingRange("2026-11-20", "2026-11-26");
    const report = calculateSalesReport(range, [order(1)]);
    const pdf = createSalesReportPdf(report, new Date("2026-11-27T11:00:00Z"));
    expect(pdf.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
  });

  it("paginates reconciliation rows for larger reports", () => {
    const range = createReportingRange("2026-11-20", "2026-11-26");
    const report = calculateSalesReport(range, Array.from({ length: 60 }, (_, index) => order(index + 1)));
    const pdf = createSalesReportPdf(report);
    expect(pdf.byteLength).toBeGreaterThan(5000);
  });
});
