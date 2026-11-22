import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getOrderByNumber: vi.fn(),
  markOrderPaid: vi.fn(),
  claimCustomerConfirmation: vi.fn(),
  sendOrderConfirmationToCustomer: vi.fn(),
  completeCustomerConfirmation: vi.fn(),
  releaseCustomerConfirmation: vi.fn(),
  addOrderActivity: vi.fn(),
  claimAdminNotification: vi.fn(),
  notifyNewOrder: vi.fn(),
  completeAdminNotification: vi.fn(),
  releaseAdminNotification: vi.fn(),
  capturePayPalOrder: vi.fn(),
  paypalAmountToCents: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    getOrderByNumber: mocks.getOrderByNumber,
    markOrderPaid: mocks.markOrderPaid,
    claimCustomerConfirmation: mocks.claimCustomerConfirmation,
    completeCustomerConfirmation: mocks.completeCustomerConfirmation,
    releaseCustomerConfirmation: mocks.releaseCustomerConfirmation,
    addOrderActivity: mocks.addOrderActivity,
    claimAdminNotification: mocks.claimAdminNotification,
    completeAdminNotification: mocks.completeAdminNotification,
    releaseAdminNotification: mocks.releaseAdminNotification,
  },
}));
vi.mock("@/lib/admin-auth", () => ({
  isAdminAuthed: vi.fn(async () => false),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "private-order-token" }) }),
}));
vi.mock("@/lib/order-access", () => ({
  hasOrderAccess: (order: unknown, token: string) =>
    Boolean(order && token === "private-order-token"),
  orderAccessCookieName: () => "order-access",
}));
vi.mock("@/lib/notifications", () => ({
  notifyNewOrder: mocks.notifyNewOrder,
  sendOrderConfirmationToCustomer: mocks.sendOrderConfirmationToCustomer,
}));
vi.mock("@/lib/payments/paypal", () => ({
  capturePayPalOrder: mocks.capturePayPalOrder,
  paypalAmountToCents: mocks.paypalAmountToCents,
}));

import { GET, POST } from "./route";

const order = {
  id: 8,
  orderNumber: "EYC-ABC123",
  paymentMethod: "paypal",
  paymentProviderOrderId: "PPORDER123",
  paymentStatus: "pending",
  totalCents: 3300,
  currency: "USD",
};

function request() {
  return new Request(
    "https://shop.example.test/api/payments/paypal/capture?orderNumber=EYC-ABC123&token=PPORDER123",
  );
}

function postRequest(body: unknown) {
  return new Request("https://shop.example.test/api/payments/paypal/capture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PayPal capture return route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getOrderByNumber.mockResolvedValue(order);
    mocks.paypalAmountToCents.mockReturnValue(3300);
    mocks.capturePayPalOrder.mockResolvedValue({
      status: "COMPLETED",
      purchase_units: [
        {
          payments: {
            captures: [
              {
                id: "PP-CAPTURE-456",
                status: "COMPLETED",
                amount: { currency_code: "USD", value: "33.00" },
              },
            ],
          },
        },
      ],
    });
    mocks.markOrderPaid.mockResolvedValue({
      ...order,
      paymentStatus: "paid",
      paymentReference: "PP-CAPTURE-456",
    });
    mocks.claimCustomerConfirmation.mockResolvedValue(false);
    mocks.claimAdminNotification.mockResolvedValue(false);
  });
  afterEach(() => vi.restoreAllMocks());

  it("verifies and records a completed capture before redirecting to confirmation", async () => {
    const response = await GET(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://shop.example.test/order/EYC-ABC123?payment=success",
    );
    expect(mocks.capturePayPalOrder).toHaveBeenCalledWith(
      "PPORDER123",
      "EYC-ABC123",
    );
    expect(mocks.markOrderPaid).toHaveBeenCalledWith(
      "EYC-ABC123",
      expect.objectContaining({
        paymentMethod: "paypal",
        paymentReference: "PP-CAPTURE-456",
        amountPaidCents: 3300,
      }),
    );
  });

  it("does not mark an amount or currency mismatch as paid", async () => {
    mocks.paypalAmountToCents.mockReturnValue(3200);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toContain("payment=failed");
    expect(mocks.markOrderPaid).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("rejects a PayPal token that does not belong to the stored order", async () => {
    const response = await GET(
      new Request(
        "https://shop.example.test/api/payments/paypal/capture?orderNumber=EYC-ABC123&token=OTHER",
      ),
    );

    expect(response.status).toBe(400);
    expect(mocks.capturePayPalOrder).not.toHaveBeenCalled();
  });

  it("supports Smart Buttons capture with the authenticated order", async () => {
    const response = await POST(
      postRequest({ orderNumber: "EYC-ABC123", paypalOrderId: "PPORDER123" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      orderNumber: "EYC-ABC123",
    });
    expect(mocks.markOrderPaid).toHaveBeenCalledWith(
      "EYC-ABC123",
      expect.objectContaining({ paymentReference: "PP-CAPTURE-456" }),
    );
  });

  it("rejects Smart Buttons capture for a different PayPal order", async () => {
    const response = await POST(
      postRequest({ orderNumber: "EYC-ABC123", paypalOrderId: "OTHER" }),
    );

    expect(response.status).toBe(400);
    expect(mocks.capturePayPalOrder).not.toHaveBeenCalled();
    expect(mocks.markOrderPaid).not.toHaveBeenCalled();
  });
});
