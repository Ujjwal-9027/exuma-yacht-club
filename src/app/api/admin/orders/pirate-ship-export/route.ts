import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { isAdminAuthed } from "@/lib/admin-auth";
import {
  createPirateShipCsv,
  getPirateShipAddressIssues,
  getPirateShipEligibilityIssue,
} from "@/lib/pirate-ship-export";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  mode: z.enum(["selected", "all"]),
  orderIds: z.array(z.number().int().positive()).max(500).optional(),
  allowReexport: z.boolean().default(false),
}).strict().superRefine((request, context) => {
  if (request.mode === "selected" && (!request.orderIds?.length || new Set(request.orderIds).size !== request.orderIds.length)) {
    context.addIssue({
      code: "custom",
      message: "Select one or more distinct orders.",
      path: ["orderIds"],
    });
  }
  if (request.mode === "all" && request.orderIds?.length) {
    context.addIssue({
      code: "custom",
      message: "Order IDs are not accepted when exporting all eligible orders.",
      path: ["orderIds"],
    });
  }
});

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
    },
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthed())) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid request." }, 400);
  }
  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: "Choose valid orders to export." }, 400);
  }

  const orders = parsed.data.mode === "all"
    ? await db.listPirateShipEligibleOrders()
    : await db.getOrdersByIds(parsed.data.orderIds!);
  if (parsed.data.mode === "selected") {
    const ordersById = new Map(orders.map((order) => [order.id, order]));
    const ordered = parsed.data.orderIds!.map((id) => ordersById.get(id));
    if (ordered.some((order) => !order)) {
      return jsonResponse({ error: "One or more selected orders could not be found." }, 404);
    }
    orders.splice(0, orders.length, ...ordered as NonNullable<(typeof ordered)[number]>[]);
  }
  if (orders.length === 0) {
    return jsonResponse({ error: "There are no eligible orders to export." }, 422);
  }

  const ineligible = orders.flatMap((order) => {
    const issue = getPirateShipEligibilityIssue(order);
    return issue ? [{ orderId: order.id, orderNumber: order.orderNumber, issue }] : [];
  });
  if (ineligible.length > 0) {
    return jsonResponse({ error: "Some selected orders are not eligible for export.", orders: ineligible }, 422);
  }

  const incompleteAddresses = orders.flatMap((order) => {
    const issues = getPirateShipAddressIssues(order.shippingAddress);
    return issues.length > 0
      ? [{ orderId: order.id, orderNumber: order.orderNumber, missingFields: issues }]
      : [];
  });
  if (incompleteAddresses.length > 0) {
    return jsonResponse({
      error: "Correct the incomplete shipping addresses before exporting.",
      orders: incompleteAddresses,
    }, 422);
  }

  const previouslyExported = orders.filter(
    (order) => (order.pirateShipExportCount ?? 0) > 0 || order.pirateShipLastExportedAt,
  );
  if (previouslyExported.length > 0 && !parsed.data.allowReexport) {
    return jsonResponse({
      error: "Some orders were exported previously. Confirm to intentionally export them again.",
      previouslyExported: previouslyExported.map((order) => ({
        orderId: order.id,
        orderNumber: order.orderNumber,
        lastExportedAt: order.pirateShipLastExportedAt?.toISOString() ?? null,
      })),
    }, 409);
  }

  const exportedAt = new Date();
  const filename = `pirate-ship-orders-${exportedAt.toISOString().slice(0, 10)}.csv`;
  const csv = createPirateShipCsv(orders);
  await db.recordPirateShipExport({
    id: randomUUID(),
    exportedAt,
    orderIds: orders.map((order) => order.id),
    orderNumbers: orders.map((order) => order.orderNumber),
    filename,
  });

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
