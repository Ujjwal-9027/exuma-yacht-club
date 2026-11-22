import { afterEach, describe, expect, it, vi } from "vitest";
import { paypalAmountToCents, paypalProvider } from "./paypal";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("PayPal checkout provider", () => {
  it("creates a sandbox checkout with the exact stored total and private callback", async () => {
    vi.stubEnv("PAYPAL_CLIENT_ID", "sandbox-client-id");
    vi.stubEnv("PAYPAL_CLIENT_SECRET", "sandbox-secret");
    vi.stubEnv("PAYPAL_ENVIRONMENT", "sandbox");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test");
    vi.stubEnv("NODE_ENV", "test");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "access-token" }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "PPORDER123",
            links: [
              {
                rel: "payer-action",
                href: "https://www.sandbox.paypal.com/checkoutnow?token=PPORDER123",
              },
            ],
          }),
          { status: 201 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const checkout = await paypalProvider.createCheckout({
      orderNumber: "EYC-ORDER123",
      items: [{ name: "Cap", qty: 1, priceCents: 2500 }],
      totalCents: 3300,
      currency: "USD",
      customer: { name: "Guest", email: "guest@example.com", phone: null },
      fulfillment: "ship",
      shippingFeeCents: 800,
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://api-m.sandbox.paypal.com/v1/oauth2/token",
      expect.objectContaining({ method: "POST" }),
    );
    const createRequest = fetchMock.mock.calls[1][1] as RequestInit;
    const requestBody = JSON.parse(String(createRequest.body));
    expect(requestBody.purchase_units[0].amount).toEqual({
      currency_code: "USD",
      value: "33.00",
    });
    expect(requestBody.application_context.return_url).toBe(
      "https://shop.example.test/api/payments/paypal/capture?orderNumber=EYC-ORDER123",
    );
    expect(createRequest.headers).toMatchObject({
      "PayPal-Request-Id": expect.stringMatching(/^create-[0-9a-f]{30}$/),
    });
    expect(checkout).toEqual({
      paymentMethod: "paypal",
      paymentStatus: "pending",
      redirectUrl:
        "https://www.sandbox.paypal.com/checkoutnow?token=PPORDER123",
      paymentProviderOrderId: "PPORDER123",
    });
  });

  it("refuses to create checkout when server credentials are missing", async () => {
    vi.stubEnv("PAYPAL_CLIENT_ID", "");
    vi.stubEnv("PAYPAL_CLIENT_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      paypalProvider.createCheckout({
        orderNumber: "EYC-ORDER123",
        items: [],
        totalCents: 100,
        currency: "USD",
        customer: { name: "Guest", email: "guest@example.com", phone: null },
        fulfillment: "pickup",
        shippingFeeCents: 0,
      }),
    ).rejects.toThrow("PayPal is not configured on the server.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["12.34", 1234],
    ["0.5", 50],
    ["100", 10000],
    ["1.234", null],
    ["-1.00", null],
    ["invalid", null],
  ])("converts PayPal amount %s to cents", (amount, expected) => {
    expect(paypalAmountToCents(amount)).toBe(expected);
  });
});
