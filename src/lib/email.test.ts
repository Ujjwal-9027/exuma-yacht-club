import { afterEach, describe, expect, it, vi } from "vitest";
import { sendCustomerEmail, sendNotification } from "@/lib/email";

const emailMessage = {
  to: "customer@example.invalid",
  subject: "Test email",
  html: "<p>Test</p>",
};

describe("email delivery environment guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function configureResend() {
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("EMAIL_FROM", "Test <test@example.invalid>");
  }

  it("does not deliver or log recipient addresses outside production by default", async () => {
    configureResend();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("ALLOW_NONPRODUCTION_EMAILS", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    expect(await sendNotification(emailMessage)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(info.mock.calls.flat().join(" ")).not.toContain(emailMessage.to);
  });

  it("blocks email delivery from Vercel preview deployments", async () => {
    configureResend();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ALLOW_NONPRODUCTION_EMAILS", "true");
    vi.stubEnv("EMAIL_DELIVERY_ENABLED", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendCustomerEmail(emailMessage)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires explicit opt-in for production email delivery", async () => {
    configureResend();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("EMAIL_DELIVERY_ENABLED", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendCustomerEmail(emailMessage)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends in production when email delivery is explicitly enabled", async () => {
    configureResend();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("EMAIL_DELIVERY_ENABLED", "true");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));

    expect(await sendCustomerEmail(emailMessage)).toBe(true);
  });

  it("allows local email delivery only with explicit opt-in", async () => {
    configureResend();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("ALLOW_NONPRODUCTION_EMAILS", "true");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));

    expect(await sendCustomerEmail(emailMessage)).toBe(true);
  });
});
