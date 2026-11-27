import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/db/schema";

const mocks = vi.hoisted(() => ({
  isAdminAuthed: vi.fn(),
  getOrderById: vi.fn(),
  transitionOrderStatus: vi.fn(),
  setOrderStatus: vi.fn(),
  addOrderActivity: vi.fn(),
  restockCancelledOrder: vi.fn(),
  sendOrderCancellationToCustomer: vi.fn(),
  sendOrderConfirmationToCustomer: vi.fn(),
  sendOrderStatusUpdateToCustomer: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
  events: [] as string[],
}));

vi.mock("@/db", () => ({
  db: {
    getOrderById: mocks.getOrderById,
    transitionOrderStatus: mocks.transitionOrderStatus,
    setOrderStatus: mocks.setOrderStatus,
    addOrderActivity: mocks.addOrderActivity,
    restockCancelledOrder: mocks.restockCancelledOrder,
  },
}));
vi.mock("@/lib/admin-auth", () => ({
  clearAdminCookie: vi.fn(),
  hashPassword: vi.fn(),
  isAdminAuthed: mocks.isAdminAuthed,
  setAdminCookie: vi.fn(),
  verifyPassword: vi.fn(),
}));
vi.mock("@/lib/server-utils", () => ({
  EMAIL_RE: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  rateLimitDb: vi.fn(),
}));
vi.mock("@/lib/notifications", () => ({
  sendOrderCancellationToCustomer: mocks.sendOrderCancellationToCustomer,
  sendOrderConfirmationToCustomer: mocks.sendOrderConfirmationToCustomer,
  sendOrderStatusUpdateToCustomer: mocks.sendOrderStatusUpdateToCustomer,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { updateOrderDetailsAction } from "@/app/admin/actions";

const existingOrder: Order = {
  id: 21,
  orderNumber: "EYC-TRACK123",
  customerName: "Customer Example",
  email: "customer@example.com",
  phone: null,
  fulfillment: "ship",
  shippingMethodId: "usps_ground",
  notes: null,
  items: [],
  subtotalCents: 5000,
  totalCents: 5000,
  currency: "USD",
  status: "processing",
  fulfillmentStatus: "processing",
  paymentMethod: "stripe",
  paymentStatus: "paid",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function fulfillmentForm(status = "shipped"): FormData {
  const formData = new FormData();
  formData.set("status", status);
  formData.set("shippingCarrier", "UPS");
  formData.set("trackingNumber", "1Z 123");
  formData.set("trackingUrl", "");
  formData.set("cancellationReason", "");
  return formData;
}

describe("admin order fulfillment", () => {
  beforeEach(() => {
    mocks.events.length = 0;
    mocks.isAdminAuthed.mockResolvedValue(true);
    mocks.getOrderById
      .mockResolvedValueOnce(existingOrder)
      .mockImplementationOnce(async () => ({
        ...existingOrder,
        status: "shipped",
        fulfillmentStatus: "shipped",
        shippingCarrier: "UPS",
        trackingNumber: "1Z 123",
      }));
    mocks.transitionOrderStatus.mockImplementation(async () => {
      mocks.events.push("persist");
      return true;
    });
    mocks.addOrderActivity.mockResolvedValue(undefined);
    mocks.sendOrderStatusUpdateToCustomer.mockImplementation(async (order: Order) => {
      mocks.events.push("email");
      expect(order.shippingCarrier).toBe("UPS");
      expect(order.trackingNumber).toBe("1Z 123");
    });
  });

  it("persists tracking before sending one shipment email", async () => {
    await expect(
      updateOrderDetailsAction(21, fulfillmentForm()),
    ).rejects.toThrow("REDIRECT:/admin/orders/21?notice=fulfilment-saved");

    expect(mocks.transitionOrderStatus).toHaveBeenCalledWith(
      21,
      "processing",
      "processing",
      "shipped",
      expect.objectContaining({
        shippingCarrier: "UPS",
        trackingNumber: "1Z 123",
      }),
    );
    expect(mocks.events).toEqual(["persist", "email"]);
    expect(mocks.sendOrderStatusUpdateToCustomer).toHaveBeenCalledTimes(1);
  });

  it("does not send a duplicate email when a concurrent transition loses the compare-and-set", async () => {
    mocks.transitionOrderStatus.mockResolvedValue(false);

    await expect(
      updateOrderDetailsAction(21, fulfillmentForm()),
    ).rejects.toThrow("REDIRECT:/admin/orders/21?error=fulfilment-conflict");

    expect(mocks.sendOrderStatusUpdateToCustomer).not.toHaveBeenCalled();
  });
});
