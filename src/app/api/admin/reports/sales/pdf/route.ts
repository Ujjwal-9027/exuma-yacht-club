import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import {
  calculateSalesReport,
  resolveSalesReportRange,
  type SalesReport,
} from "@/lib/sales-report";
import { createSalesReportPdf } from "@/lib/sales-report-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isAdminAuthed())) {
    const acceptsHtml = request.headers.get("accept")?.includes("text/html");
    if (acceptsHtml) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const range = resolveSalesReportRange({
      mode: url.searchParams.get("mode") ?? undefined,
      start: url.searchParams.get("start") ?? undefined,
      end: url.searchParams.get("end") ?? undefined,
      month: url.searchParams.get("month") ?? undefined,
    });
    const [orders, olderRefunds] = await Promise.all([
      db.listSalesReportOrders(range.start, range.endExclusive),
      db.listSalesReportRefunds(range.start, range.endExclusive),
    ]);
    const report: SalesReport = calculateSalesReport(range, orders, olderRefunds);
    const pdf = createSalesReportPdf(report);
    const filename = `EYC-Weekly-Sales-${range.startKey}-to-${range.endKey}.pdf`;

    const body = Buffer.from(pdf);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Sales PDF export failed", error);
    return NextResponse.json({ error: "Sales report could not be generated." }, { status: 500 });
  }
}
