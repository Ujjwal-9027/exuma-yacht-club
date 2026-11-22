import { describe, expect, it } from "vitest";
import type { Inquiry } from "@/db/schema";
import { buildInquiryNotificationEmail } from "./inquiry-email";

const inquiry: Inquiry = {
  id: 12,
  type: "general",
  fullName: "Nirbhay Pundir",
  email: "guest@example.com",
  phone: null,
  vesselName: null,
  vesselLength: null,
  arrivalDate: null,
  departureDate: null,
  timeOfDay: null,
  serviceRequirements: null,
  partySize: null,
  message: "Hello",
  handled: false,
  createdAt: new Date("2026-11-22T16:00:00.000Z"),
};

describe("inquiry notification email", () => {
  it("builds branded contact notifications with a usable reply address", () => {
    const email = buildInquiryNotificationEmail(inquiry);

    expect(email.subject).toBe(
      "New Contact Message | Exuma Yacht Club — Nirbhay Pundir",
    );
    expect(email.replyTo).toBe("guest@example.com");
    expect(email.html).toContain('bgcolor="#09283A"');
    expect(email.html).toContain('bgcolor="#F6F3ED"');
    expect(email.html).toContain("New Guest Enquiry");
    expect(email.html).toContain('href="mailto:guest@example.com"');
    expect(email.html).toContain("Guest information");
    expect(email.text).toContain("Guest message:\nHello");
  });

  it("preserves long message text and line breaks while escaping HTML", () => {
    const message = `A & B <script>alert("no")</script>\n${"Long guest message. ".repeat(160)}`;
    const email = buildInquiryNotificationEmail({
      ...inquiry,
      fullName: "Guest\r\nInjected subject",
      message,
    });

    expect(email.subject).toBe(
      "New Contact Message | Exuma Yacht Club — Guest Injected subject",
    );
    expect(email.html).toContain(
      "A &amp; B &lt;script&gt;alert(&quot;no&quot;)&lt;/script&gt;<br>",
    );
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("Long guest message. ".repeat(160));
    expect(email.text).toContain(message);
  });

  it("omits missing phone details and reply actions for an invalid address", () => {
    const email = buildInquiryNotificationEmail({
      ...inquiry,
      email: "not-an-email",
    });

    expect(email.html).not.toContain("Phone number");
    expect(email.html).not.toContain("Reply to Guest");
    expect(email.html).not.toContain("mailto:");
    expect(email.replyTo).toBeUndefined();
  });

  it.each([
    ["dockage", "New Marina Enquiry"],
    ["stay", "New Room Booking Enquiry"],
    ["dining", "New Restaurant Enquiry"],
    ["fuel", "New Fuel Enquiry"],
  ])("uses the %s enquiry subject", (type, subject) => {
    expect(buildInquiryNotificationEmail({ ...inquiry, type }).subject).toBe(
      `${subject} | Exuma Yacht Club — Nirbhay Pundir`,
    );
  });
});
