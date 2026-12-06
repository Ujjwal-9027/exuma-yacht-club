import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getManagedSiteSettings: vi.fn(),
  sendNotification: vi.fn(),
  buildTransactionalOrderEmail: vi.fn(),
  getAppBaseUrl: vi.fn(),
}));

vi.mock("@/lib/email", () => ({
  escapeHtml: (value: string) => value,
  sendCustomerEmail: vi.fn(),
  sendNotification: mocks.sendNotification,
}));
vi.mock("@/lib/managed-site", () => ({
  getManagedSiteSettings: mocks.getManagedSiteSettings,
}));
vi.mock("@/lib/transactional-email", () => ({
  buildTransactionalOrderEmail: mocks.buildTransactionalOrderEmail,
}));
vi.mock("@/lib/app-url", () => ({
  getAppBaseUrl: mocks.getAppBaseUrl,
}));

import type { Inquiry, Order } from "@/db/schema";
import { notifyNewInquiry, notifyNewOrder } from "./notifications";

const inquiry: Inquiry = {
  id: 8,
  type: "general",
  fullName: "Guest Name",
  email: "guest@example.com",
  phone: null,
  vesselName: null,
  vesselLength: null,
  arrivalDate: null,
  departureDate: null,
  timeOfDay: null,
  serviceRequirements: null,
  partySize: null,
  message: "Please contact me.",
  handled: false,
  createdAt: new Date("2026-11-22T16:00:00.000Z"),
};

const order: Order = {
  id: 21,
  orderNumber: "EYC-TRACK123",
  customerName: "Customer Example",
  email: "customer@example.com",
  phone: null,
  fulfillment: "ship",
  notes: null,
  items: [],
  subtotalCents: 5000,
  totalCents: 5000,
  currency: "USD",
  status: "pending",
  paymentMethod: "stripe",
  paymentStatus: "paid",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("inquiry notification delivery", () => {
  afterEach(() => vi.clearAllMocks());

  it("keeps the configured recipient and sets the validated guest Reply-To", async () => {
    mocks.getManagedSiteSettings.mockResolvedValue({
      inquiryNotificationEmail: "staff@example.com",
    });
    mocks.sendNotification.mockResolvedValue(true);

    await notifyNewInquiry(inquiry);

    expect(mocks.sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "staff@example.com",
        replyTo: "guest@example.com",
        subject:
          "New Contact Message | Exuma Yacht Club — Guest Name",
        text: expect.stringContaining("Please contact me."),
      }),
    );
  });
});

describe("order notification delivery", () => {
  afterEach(() => vi.clearAllMocks());

  it("sends the branded confirmation format to the configured admin recipient", async () => {
    const settings = {
      orderNotificationEmail: "orders@example.com",
      orderStatusEmailTemplates: { pending: { subject: "Pending", body: "Pending" } },
    };
    const email = {
      subject: "New Shop Order EYC-TRACK123 — Exuma Yacht Club",
      html: "<html>branded order confirmation</html>",
      text: "New shop order",
    };
    mocks.getManagedSiteSettings.mockResolvedValue(settings);
    mocks.getAppBaseUrl.mockReturnValue("https://example.com");
    mocks.buildTransactionalOrderEmail.mockReturnValue(email);
    mocks.sendNotification.mockResolvedValue(true);

    await expect(notifyNewOrder(order)).resolves.toBe(true);

    expect(mocks.buildTransactionalOrderEmail).toHaveBeenCalledWith(
      order,
      "pending",
      settings.orderStatusEmailTemplates,
      "https://example.com/admin/orders/21",
    );
    expect(mocks.sendNotification).toHaveBeenCalledWith({
      to: settings.orderNotificationEmail,
      subject: email.subject,
      html: email.html,
      text: email.text,
      replyTo: order.email,
    });
  });
});
