import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getManagedSiteSettings: vi.fn(),
  sendNotification: vi.fn(),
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
  buildTransactionalOrderEmail: vi.fn(),
}));

import type { Inquiry } from "@/db/schema";
import { notifyNewInquiry } from "./notifications";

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
