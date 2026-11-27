import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/db/schema";

const mocks = vi.hoisted(() => ({
  getOrdersByIds: vi.fn(),
  listPirateShipEligibleOrders: vi.fn(),
  recordPirateShipExport: vi.fn(),
  isAdminAuthed: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    getOrdersByIds: mocks.getOrdersByIds,
    listPirateShipEligibleOrders: mocks.listPirateShipEligibleOrders,
    recordPirateShipExport: mocks.recordPirateShipExport,
  },
}));
vi.mock("@/lib/admin-auth", () => ({ isAdminAuthed: mocks.isAdminAuthed }));

import { POST } from "@/app/api/admin/orders/pirate-ship-export/route";

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 2,
    orderNumber: "EYC-1002",
    customerName: "Billing Customer",
    email: "billing@example.test",
    phone: null,
    shippingAddress: {
      recipientName: "Taylor Sample",
      addressLine1: "22 Ocean Ave",
      addressLine2: null,
      city: "Miami Beach",
      region: "FL",
      postalCode: "02108",
      country: "United States",
    },
    fulfillment: "ship",
    shippingMethodId: "usps_ground",
    notes: null,
    items: [],
    subtotalCents: 1000,
    totalCents: 1000,
    currency: "USD",
    status: "processing",
    paymentMethod: "stripe",
    paymentStatus: "paid",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function request(body: unknown): Request {
  return new Request("https://example.test/api/admin/orders/pirate-ship-export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isAdminAuthed.mockResolvedValue(true);
  mocks.recordPirateShipExport.mockResolvedValue(undefined);
  mocks.getOrdersByIds.mockResolvedValue([order()]);
  mocks.listPirateShipEligibleOrders.mockResolvedValue([order()]);
});

describe("POST Pirate Ship export", () => {
  it("rejects unauthorized requests before reading orders", async () => {
    mocks.isAdminAuthed.mockResolvedValue(false);
    const response = await POST(request({ mode: "selected", orderIds: [2] }));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.getOrdersByIds).not.toHaveBeenCalled();
  });

  it("exports a selected order using its saved shipping recipient and records export-only history", async () => {
    const response = await POST(request({ mode: "selected", orderIds: [2] }));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(/pirate-ship-orders-\d{4}-\d{2}-\d{2}\.csv/);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(await response.text()).toContain(
      "Taylor Sample,22 Ocean Ave,,Miami Beach,FL,02108,US",
    );
    expect(mocks.recordPirateShipExport).toHaveBeenCalledWith(expect.objectContaining({
      orderIds: [2],
      orderNumbers: ["EYC-1002"],
    }));
  });

  it("exports multiple selected orders together", async () => {
    mocks.getOrdersByIds.mockResolvedValue([
      order(),
      order({
        id: 3,
        orderNumber: "EYC-1003",
        shippingAddress: {
          recipientName: "Morgan Example",
          addressLine1: "14 Bay Street",
          addressLine2: "Unit 2",
          city: "Nassau",
          region: null,
          postalCode: "N-1234",
          country: "Bahamas",
        },
        shippingMethodId: "first_class_international",
      }),
    ]);
    const response = await POST(request({ mode: "selected", orderIds: [2, 3] }));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(csv.match(/EYC-/g)).toBeNull();
    expect(csv).toContain("Taylor Sample,22 Ocean Ave,,Miami Beach,FL,02108,US");
    expect(csv).toContain("Morgan Example,14 Bay Street,Unit 2,Nassau,,N-1234,BS");
    expect(mocks.recordPirateShipExport).toHaveBeenCalledWith(expect.objectContaining({
      orderIds: [2, 3],
      orderNumbers: ["EYC-1002", "EYC-1003"],
    }));
  });

  it("exports all eligible orders via the all-orders database query", async () => {
    const response = await POST(request({ mode: "all" }));

    expect(response.status).toBe(200);
    expect(mocks.listPirateShipEligibleOrders).toHaveBeenCalledOnce();
    expect(mocks.getOrdersByIds).not.toHaveBeenCalled();
  });

  it("identifies incomplete addresses without returning address contents or recording an export", async () => {
    mocks.getOrdersByIds.mockResolvedValue([
      order({ shippingAddress: { ...order().shippingAddress!, recipientName: null } }),
    ]);
    const response = await POST(request({ mode: "selected", orderIds: [2] }));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(JSON.stringify(body)).not.toContain("Ocean Ave");
    expect(body.orders[0].missingFields).toContain("Recipient name");
    expect(mocks.recordPirateShipExport).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation to re-export an already exported order", async () => {
    mocks.getOrdersByIds.mockResolvedValue([order({
      pirateShipExportCount: 1,
      pirateShipLastExportedAt: new Date("2026-01-02T03:04:05Z"),
    })]);
    const warning = await POST(request({ mode: "selected", orderIds: [2] }));
    expect(warning.status).toBe(409);
    expect(mocks.recordPirateShipExport).not.toHaveBeenCalled();

    const confirmed = await POST(request({
      mode: "selected",
      orderIds: [2],
      allowReexport: true,
    }));
    expect(confirmed.status).toBe(200);
    expect(mocks.recordPirateShipExport).toHaveBeenCalledOnce();
  });

  it("does not export unpaid orders but allows Miami local delivery", async () => {
    mocks.getOrdersByIds.mockResolvedValue([order({ paymentStatus: "unpaid" })]);
    const unpaid = await POST(request({ mode: "selected", orderIds: [2] }));
    expect(unpaid.status).toBe(422);

    mocks.getOrdersByIds.mockResolvedValue([order({ shippingMethodId: "miami_local" })]);
    const localDelivery = await POST(request({ mode: "selected", orderIds: [2], allowReexport: true }));
    expect(localDelivery.status).toBe(200);
    expect(mocks.recordPirateShipExport).toHaveBeenCalledOnce();
  });
});
