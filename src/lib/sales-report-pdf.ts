import { jsPDF } from "jspdf";
import {
  formatReportingRange,
  REPORT_TIME_ZONE,
  type SalesReport,
} from "@/lib/sales-report";

function usd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function addFooter(pdf: jsPDF, pageNumber: number, pageCount: number, generationTime: Date) {
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(210, 205, 195);
  pdf.line(36, height - 42, width - 36, height - 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(95, 103, 108);
  pdf.text("Data source: MongoDB paid orders and historical order-item snapshots.", 36, height - 30);
  pdf.text(`Generated ${generationTime.toISOString()} • ${REPORT_TIME_ZONE} • Paid payments by paymentDate • Customer PII excluded`, 36, height - 20);
  pdf.text(`Page ${pageNumber} of ${pageCount}`, width - 36, height - 20, { align: "right" });
}

export function createSalesReportPdf(report: SalesReport, generationTime = new Date()) {
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  let y = 44;

  pdf.setFillColor(12, 39, 51);
  pdf.rect(0, 0, width, 82, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.text("EXUMA YACHT CLUB", 36, 38);
  pdf.setFontSize(13);
  pdf.text("Weekly store sales", 36, 58);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("Reporting date range • America/New_York • USD • Paid orders / Units sold / Total paid", 36, 72);
  y = 104;

  pdf.setTextColor(25, 48, 61);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(`Reporting period: ${formatReportingRange(report.range)} (exclusive end ${report.range.endExclusive.toISOString()})`, 36, y);
  y += 24;

  pdf.setFillColor(232, 238, 238);
  pdf.roundedRect(36, y, width - 72, 46, 4, 4, "F");
  const metricX = [36, 220, 404, 588];
  const metrics = [
    ["PAID ORDERS", String(report.paidOrders)],
    ["UNITS SOLD", String(report.unitsSold)],
    ["PRODUCT SALES", usd(report.productSalesCents)],
    ["TOTAL PAID", usd(report.grossPaymentsCents)],
  ];
  metrics.forEach(([label, value], index) => {
    pdf.setTextColor(130, 104, 63);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text(label, metricX[index] + 14, y + 15);
    pdf.setTextColor(12, 39, 51);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(value, metricX[index] + 14, y + 34);
  });
  y += 64;

  const section = (title: string) => {
    pdf.setTextColor(12, 39, 51);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(title, 36, y);
    y += 12;
  };

  section("Daily sales");
  const columns = [36, 180, 260, 350, 470, 590, width - 36];
  pdf.setFillColor(12, 72, 82);
  pdf.rect(36, y, width - 72, 22, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  ["Date (ET)", "Orders", "Units", "Products", "Shipping", "Total"].forEach((label, index) => {
    const x = index === 0 ? columns[0] + 8 : columns[index + 1] - 8;
    pdf.text(label, x, y + 14, index === 0 ? undefined : { align: "right" });
  });
  y += 22;

  report.daily.forEach((row, index) => {
    if (index % 2 === 1) {
      pdf.setFillColor(244, 247, 246);
      pdf.rect(36, y, width - 72, 18, "F");
    }
    pdf.setTextColor(32, 48, 55);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(row.dateKey, columns[0] + 8, y + 12);
    [row.orders, row.units, usd(row.productCents), usd(row.shippingCents), usd(row.totalCents)].forEach((value, valueIndex) => {
      pdf.text(String(value), columns[valueIndex + 2] - 8, y + 12, { align: "right" });
    });
    y += 18;
  });

  pdf.setFillColor(201, 168, 106);
  pdf.rect(36, y, width - 72, 20, "F");
  pdf.setTextColor(12, 39, 51);
  pdf.setFont("helvetica", "bold");
  pdf.text("Totals", columns[0] + 8, y + 13);
  [report.paidOrders, report.unitsSold, report.productSalesCents, report.shippingCents, report.grossPaymentsCents].forEach((value, index) => {
    const formatted = index < 2 ? String(value) : usd(value);
    pdf.text(formatted, columns[index + 2] - 8, y + 13, { align: "right" });
  });
  y += 38;

  section("Product breakdown");
  pdf.setFillColor(12, 72, 82);
  pdf.rect(36, y, 360, 20, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.text("Product / variant", 44, y + 13);
  pdf.text("Qty", 330, y + 13, { align: "right" });
  pdf.text("Revenue", 388, y + 13, { align: "right" });
  y += 20;
  report.products.forEach((row, index) => {
    if (index % 2 === 1) {
      pdf.setFillColor(244, 247, 246);
      pdf.rect(36, y, 360, 18, "F");
    }
    pdf.setTextColor(32, 48, 55);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    const name = row.variant ? `${row.name} — ${row.variant}` : row.name;
    pdf.text(pdf.splitTextToSize(name, 270) as string[], 44, y + 12);
    pdf.text(String(row.quantity), 330, y + 12, { align: "right" });
    pdf.text(usd(row.revenueCents), 388, y + 12, { align: "right" });
    y += 18;
  });
  if (report.products.length === 0) {
    pdf.setTextColor(95, 103, 108);
    pdf.text("No paid product sales in this period.", 44, y + 12);
  }

  pdf.addPage();
  y = 44;
  pdf.setFillColor(12, 39, 51);
  pdf.rect(0, 0, width, 48, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("Order reconciliation", 36, 31);
  y = 72;

  const reconcileColumns = [36, 210, 420, 520, width - 36];
  pdf.setFillColor(12, 72, 82);
  pdf.rect(36, y, width - 72, 22, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  ["Order number", "Payment date (ET)", "Units", "Actual paid"].forEach((label, index) => {
    pdf.text(label, reconcileColumns[index] + (index === 0 ? 8 : 0), y + 14, index === 0 ? undefined : { align: "right" });
  });
  y += 22;
  report.reconciliation.forEach((row, index) => {
    if (index % 2 === 1) { pdf.setFillColor(244, 247, 246); pdf.rect(36, y, width - 72, 18, "F"); }
    pdf.setTextColor(32, 48, 55);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(row.orderNumber, reconcileColumns[0] + 8, y + 12);
    pdf.text(row.dateKey, reconcileColumns[1], y + 12, { align: "right" });
    pdf.text(String(row.units), reconcileColumns[2], y + 12, { align: "right" });
    pdf.text(row.paidCents === null ? "Unavailable" : usd(row.paidCents), reconcileColumns[3], y + 12, { align: "right" });
    y += 18;
  });

  y += 14;
  pdf.setTextColor(12, 39, 51);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text("Financial reconciliation", 36, y);
  y += 18;
  const financial = [
    ["Product sales", usd(report.productSalesCents)],
    ["Shipping charges", usd(report.shippingCents)],
    ["Discounts", `-${usd(report.discountCents)}`],
    ["Taxes", usd(report.taxCents)],
    ["Additional fees / tips", report.limitations.some((v) => v.includes("Additional-fee")) ? "Unavailable" : usd(report.additionalFeeCents)],
    ["Refunds on period orders", report.refundsOnPeriodOrdersCents > 0 ? `-${usd(report.refundsOnPeriodOrdersCents)}` : usd(report.refundsOnPeriodOrdersCents)],
    ["Refunds on older orders", report.refundsOlderOrdersCents > 0 ? `-${usd(report.refundsOlderOrdersCents)}` : usd(report.refundsOlderOrdersCents)],
    ["Gross payments", usd(report.grossPaymentsCents)],
    ["Net collected", report.netCollectedCents === null ? "Unavailable" : usd(report.netCollectedCents)],
  ] as const;
  financial.forEach(([label, value], index) => {
    const highlight = index >= 7;
    if (highlight) { pdf.setFillColor(index === 8 ? 201 : 232, index === 8 ? 168 : 238, index === 8 ? 106 : 238); pdf.rect(36, y - 10, 300, 18, "F"); }
    pdf.setTextColor(32, 48, 55);
    pdf.setFont("helvetica", highlight ? "bold" : "normal");
    pdf.setFontSize(8);
    pdf.text(label, 44, y);
    pdf.text(value, 328, y, { align: "right" });
    y += 20;
  });

  if (report.limitations.length > 0) {
    y += 10;
    pdf.setTextColor(143, 53, 38);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text("Financial limitations", 36, y);
    y += 12;
    pdf.setFont("helvetica", "normal");
    report.limitations.forEach((limitation) => {
      pdf.text(pdf.splitTextToSize(`• ${limitation}`, width - 72) as string[], 36, y);
      y += 12;
    });
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    addFooter(pdf, page, pageCount, generationTime);
  }

  return new Uint8Array(pdf.output("arraybuffer") as ArrayBuffer);
}
