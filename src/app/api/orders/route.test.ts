import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  rateLimitDb: vi.fn(async () => true),
}));

vi.mock("@/db", () => ({ db: { createOrder: mocks.createOrder } }));
vi.mock("@/lib/server-utils", () => ({
  EMAIL_RE: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  clean: (value: unknown, maxLength: number) =>
    typeof value === "string" ? value.trim().slice(0, maxLength) : "",
  clientKey: () => "test-client",
  rateLimitDb: mocks.rateLimitDb,
}));

import { POST } from "@/app/api/orders/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST orders production payment guard", () => {
  it("logs the failed order stage without exposing exception details", async () => {
    mocks.rateLimitDb.mockRejectedValueOnce(new Error("private diagnostic"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
    });

    const response = await POST(request);

    expect(response.status).toBe(500);
    expect(errorSpy).toHaveBeenCalledWith(
      "Order creation failed during database rate limit:",
      "Error",
    );
    expect(errorSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      "private diagnostic",
    );
  });

  it("rejects client-selected demo payments without creating a paid order", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ demoPayment: true }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      ok: false,
      error: "Demo payments are unavailable for the configured payment provider.",
    });
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("rejects demo payments when a real gateway is configured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PAYMENT_PROVIDER", "paypal");
    const request = new Request("https://example.test/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ demoPayment: true }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });
});