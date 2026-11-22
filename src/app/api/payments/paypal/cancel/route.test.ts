import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getOrderByNumber: vi.fn(),
  markOrderPaymentFailed: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    getOrderByNumber: mocks.getOrderByNumber,
    markOrderPaymentFailed: mocks.markOrderPaymentFailed,
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "private-order-token" }) }),
}));
vi.mock("@/lib/admin-auth", () => ({
  isAdminAuthed: vi.fn(async () => false),
}));
vi.mock("@/lib/order-access", () => ({
  hasOrderAccess: (order: unknown, token: string) =>
    Boolean(order && token === "private-order-token"),
  orderAccessCookieName: () => "order-access",
}));

import { POST } from "./route";

const order = {
  orderNumber: "EYC-ABC123",
  paymentMethod: "paypal",
  paymentProviderOrderId: "PPORDER123",
  paymentStatus: "pending",
};

function request(body: unknown) {
  return new Request("https://shop.example.test/api/payments/paypal/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PayPal cancellation route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getOrderByNumber.mockResolvedValue(order);
    mocks.markOrderPaymentFailed.mockResolvedValue(order);
  });

  it("marks the matching unpaid PayPal order as failed", async () => {
    const response = await POST(
      request({ orderNumber: "EYC-ABC123", paypalOrderId: "PPORDER123" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.markOrderPaymentFailed).toHaveBeenCalledWith(
      "EYC-ABC123",
      { paymentMethod: "paypal" },
    );
  });

  it("does not cancel a different provider order", async () => {
    const response = await POST(
      request({ orderNumber: "EYC-ABC123", paypalOrderId: "OTHER" }),
    );

    expect(response.status).toBe(400);
    expect(mocks.markOrderPaymentFailed).not.toHaveBeenCalled();
  });
});
