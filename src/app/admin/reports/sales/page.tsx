import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { AdminShell } from "@/components/admin-shell";
import { db } from "@/db";
import { formatMoney } from "@/lib/format";
import {
  addDaysKey,
  calculateSalesReport,
  formatReportingRange,
  resolveSalesReportRange,
  REPORT_TIME_ZONE,
} from "@/lib/sales-report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin — Sales reports",
  robots: { index: false, follow: false },
};

export default async function SalesReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const normalized = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  ) as { mode?: string; start?: string; end?: string; month?: string };
  const range = resolveSalesReportRange(normalized);
  const [orders, olderRefunds] = await Promise.all([
    db.listSalesReportOrders(range.start, range.endExclusive),
    db.listSalesReportRefunds(range.start, range.endExclusive),
  ]);
  const report = calculateSalesReport(range, orders, olderRefunds);
  const query = new URLSearchParams(
    normalized as Record<string, string>,
  ).toString();
  const pdfHref = `/api/admin/reports/sales/pdf${query ? `?${query}` : ""}`;
  const previousStart = addDaysKey(range.startKey, -7);
  const nextStart = addDaysKey(range.startKey, 7);

  return (
    <AdminShell title="Sales Reports">
      <div className="space-y-6">
        <section className="border border-sand-300 bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-600">
                Reporting period
              </p>
              <h2 className="mt-2 font-display text-2xl text-navy-900">
                {formatReportingRange(range)}
              </h2>
              <p className="mt-1 text-xs text-ink-500">
                Friday–Thursday • {REPORT_TIME_ZONE} • USD
              </p>
            </div>
            <a
              href={pdfHref}
              download
              className="inline-flex items-center gap-2 border border-navy-900 bg-navy-900 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory-50 transition-colors hover:bg-teal-800"
            >
              <Download className="h-4 w-4" /> Download PDF
            </a>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-sand-200 pt-4">
            <Link
              href="/admin/reports/sales"
              className="border border-sand-300 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-gold-500"
            >
              Previous completed
            </Link>
            <Link
              href="/admin/reports/sales?mode=current"
              className="border border-sand-300 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-gold-500"
            >
              Current week
            </Link>
            <Link
              href="/admin/reports/sales?mode=month"
              className="border border-sand-300 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-gold-500"
            >
              Monthly
            </Link>
            <Link
              href={`/admin/reports/sales?mode=week&start=${previousStart}`}
              className="ml-auto inline-flex items-center gap-1 border border-sand-300 px-3 py-2 text-xs font-semibold text-navy-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </Link>
            <Link
              href={`/admin/reports/sales?mode=week&start=${nextStart}`}
              className="inline-flex items-center gap-1 border border-sand-300 px-3 py-2 text-xs font-semibold text-navy-900"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            action="/admin/reports/sales"
          >
            <input type="hidden" name="mode" value="custom" />
            <label className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500">
              Start
              <input
                className="field mt-1 block"
                type="date"
                name="start"
                defaultValue={range.startKey}
                required
              />
            </label>
            <label className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500">
              End
              <input
                className="field mt-1 block"
                type="date"
                name="end"
                defaultValue={range.endKey}
                required
              />
            </label>
            <button
              className="border border-navy-900 px-4 py-2.5 text-xs font-semibold text-navy-900"
              type="submit"
            >
              Apply range
            </button>
          </form>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Paid orders", String(report.paidOrders)],
            ["Units sold", String(report.unitsSold)],
            ["Product sales", formatMoney(report.productSalesCents, "USD")],
            ["Gross payments", formatMoney(report.grossPaymentsCents, "USD")],
          ].map(([label, value]) => (
            <div key={label} className="border border-sand-300 bg-white p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                {label}
              </p>
              <p className="mt-2 font-display text-3xl text-navy-900">
                {value}
              </p>
            </div>
          ))}
        </section>

        {report.limitations.length > 0 && (
          <div
            role="alert"
            className="border border-[#e3c2bb] bg-[#fbf1ef] p-4 text-sm text-[#8f3526]"
          >
            <p className="font-semibold">Data limitations</p>
            <ul className="mt-2 list-disc pl-5">
              {report.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </div>
        )}

        <section className="border border-sand-300 bg-white">
          <div className="border-b border-sand-200 px-5 py-4">
            <h2 className="font-display text-xl text-navy-900">Daily sales</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="bg-[#0c4852] text-ivory-50">
                  <th className="px-4 py-3">Date (ET)</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3 text-right">Products</th>
                  <th className="px-4 py-3 text-right">Shipping</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-200">
                {report.daily.map((row, index) => (
                  <tr
                    key={row.dateKey}
                    className={index % 2 ? "bg-[#f4f7f6]" : "bg-white"}
                  >
                    <td className="px-4 py-3 font-medium text-navy-900">
                      {row.dateKey}
                    </td>
                    <td className="px-4 py-3 text-right">{row.orders}</td>
                    <td className="px-4 py-3 text-right">{row.units}</td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(row.productCents, "USD")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatMoney(row.shippingCents, "USD")}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-navy-900">
                      {formatMoney(row.totalCents, "USD")}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gold-100 font-semibold text-navy-950">
                  <td className="px-4 py-3">Totals</td>
                  <td className="px-4 py-3 text-right">{report.paidOrders}</td>
                  <td className="px-4 py-3 text-right">{report.unitsSold}</td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(report.productSalesCents, "USD")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(report.shippingCents, "USD")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(report.grossPaymentsCents, "USD")}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="border border-sand-300 bg-white">
            <div className="border-b border-sand-200 px-5 py-4">
              <h2 className="font-display text-xl text-navy-900">
                Product breakdown
              </h2>
            </div>
            {report.products.length === 0 ? (
              <p className="p-5 text-sm text-ink-500">
                No paid product sales in this period.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-ivory-100">
                    <th className="px-5 py-3">Product / variant</th>
                    <th className="px-5 py-3 text-right">Qty</th>
                    <th className="px-5 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-200">
                  {report.products.map((row) => (
                    <tr key={`${row.name}-${row.variant}`}>
                      <td className="px-5 py-3">
                        <span className="font-medium text-navy-900">
                          {row.name}
                        </span>
                        {row.variant && (
                          <span className="block text-xs text-ink-500">
                            {row.variant}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">{row.quantity}</td>
                      <td className="px-5 py-3 text-right font-semibold">
                        {formatMoney(row.revenueCents, "USD")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="border border-sand-300 bg-white">
            <div className="border-b border-sand-200 px-5 py-4">
              <h2 className="font-display text-xl text-navy-900">
                Financial reconciliation
              </h2>
            </div>
            <dl className="divide-y divide-sand-200 px-5 text-sm">
              {[
                ["Product sales", formatMoney(report.productSalesCents, "USD")],
                ["Shipping charges", formatMoney(report.shippingCents, "USD")],
                ["Discounts", `-${formatMoney(report.discountCents, "USD")}`],
                ["Taxes", formatMoney(report.taxCents, "USD")],
                [
                  "Refunds on period orders",
                  `-${formatMoney(report.refundsOnPeriodOrdersCents, "USD")}`,
                ],
                [
                  "Refunds on older orders",
                  `-${formatMoney(report.refundsOlderOrdersCents, "USD")}`,
                ],
                [
                  "Gross payments",
                  formatMoney(report.grossPaymentsCents, "USD"),
                ],
                [
                  "Net collected",
                  report.netCollectedCents === null
                    ? "Unavailable"
                    : formatMoney(report.netCollectedCents, "USD"),
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3">
                  <dt className="text-ink-500">{label}</dt>
                  <dd className="font-semibold text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <section className="border border-sand-300 bg-white">
          <div className="border-b border-sand-200 px-5 py-4">
            <h2 className="font-display text-xl text-navy-900">
              Order reconciliation
            </h2>
          </div>
          {report.reconciliation.length === 0 ? (
            <p className="p-5 text-sm text-ink-500">
              No successfully paid orders in this period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="bg-ivory-100">
                    <th className="px-5 py-3">Order number</th>
                    <th className="px-5 py-3">Payment date (ET)</th>
                    <th className="px-5 py-3 text-right">Units</th>
                    <th className="px-5 py-3 text-right">Actual paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-200">
                  {report.reconciliation.map((row) => (
                    <tr key={row.orderNumber}>
                      <td className="px-5 py-3 font-mono font-semibold text-navy-900">
                        {row.orderNumber}
                      </td>
                      <td className="px-5 py-3">{row.dateKey}</td>
                      <td className="px-5 py-3 text-right">{row.units}</td>
                      <td className="px-5 py-3 text-right font-semibold">
                        {row.paidCents === null
                          ? "Unavailable"
                          : formatMoney(row.paidCents, "USD")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
