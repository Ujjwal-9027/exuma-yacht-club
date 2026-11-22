import { createHash } from "node:crypto";
import type {
  CheckoutInput,
  CheckoutResult,
  PaymentProvider,
} from "@/lib/payments/index";

type PayPalLink = {
  href?: string;
  rel?: string;
};

type PayPalOrderResponse = {
  id?: string;
  links?: PayPalLink[];
};

export type PayPalCapture = {
  status?: string;
  id?: string;
  amount?: { currency_code?: string; value?: string };
};

export type PayPalCaptureResponse = {
  status?: string;
  purchase_units?: Array<{
    payments?: { captures?: PayPalCapture[] };
  }>;
};

function getPayPalBaseUrl(): string {
  const environment = process.env.PAYPAL_ENVIRONMENT?.toLowerCase() ?? "sandbox";
  if (environment === "live") return "https://api-m.paypal.com";
  if (environment === "sandbox") return "https://api-m.sandbox.paypal.com";
  throw new Error("PAYPAL_ENVIRONMENT must be either sandbox or live.");
}

function getPayPalCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("PayPal is not configured on the server.");
  }
  return { clientId, clientSecret };
}

async function getPayPalAccessToken(): Promise<string> {
  const { clientId, clientSecret } = getPayPalCredentials();
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`PayPal authentication failed (${response.status}).`);
  }
  const body: unknown = await response.json();
  if (
    !body ||
    typeof body !== "object" ||
    !("access_token" in body) ||
    typeof body.access_token !== "string" ||
    !body.access_token
  ) {
    throw new Error("PayPal returned an invalid access token response.");
  }
  return body.access_token;
}

function appUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_SITE_URL is required for PayPal checkout.");
    }
    return "http://localhost:3000";
  }
  const url = new URL(configuredUrl);
  if (
    url.protocol !== "https:" &&
    !(process.env.NODE_ENV !== "production" && url.hostname === "localhost")
  ) {
    throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS for PayPal checkout.");
  }
  return url.origin;
}

function amountValue(cents: number): string {
  return (cents / 100).toFixed(2);
}

function requestId(action: "create" | "capture", orderNumber: string): string {
  const hash = createHash("sha256").update(orderNumber).digest("hex").slice(0, 30);
  return `${action}-${hash}`;
}

export const paypalProvider: PaymentProvider = {
  id: "paypal",
  label: "PayPal",
  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (!Number.isSafeInteger(input.totalCents) || input.totalCents < 1) {
      throw new Error("PayPal requires a valid positive order total.");
    }
    const token = await getPayPalAccessToken();
    const baseUrl = appUrl();
    const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "PayPal-Request-Id": requestId("create", input.orderNumber),
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: input.orderNumber,
            custom_id: input.orderNumber,
            invoice_id: input.orderNumber,
            description: `Exuma Yacht Club order ${input.orderNumber}`,
            amount: {
              currency_code: input.currency.toUpperCase(),
              value: amountValue(input.totalCents),
            },
          },
        ],
        application_context: {
          brand_name: "Exuma Yacht Club",
          user_action: "PAY_NOW",
          return_url: `${baseUrl}/api/payments/paypal/capture?orderNumber=${encodeURIComponent(input.orderNumber)}`,
          cancel_url: `${baseUrl}/api/payments/paypal/cancel?orderNumber=${encodeURIComponent(input.orderNumber)}`,
        },
      }),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`PayPal could not create checkout (${response.status}).`);
    }
    const body = (await response.json()) as PayPalOrderResponse;
    const approvalLink = body.links?.find(
      (link) => link.rel === "payer-action" || link.rel === "approve",
    )?.href;
    if (!body.id || !approvalLink) {
      throw new Error("PayPal returned an incomplete checkout response.");
    }
    const approvalUrl = new URL(approvalLink);
    if (
      approvalUrl.protocol !== "https:" ||
      ![
        "www.paypal.com",
        "www.sandbox.paypal.com",
        "www.paypal.cn",
      ].includes(approvalUrl.hostname)
    ) {
      throw new Error("PayPal returned an invalid approval URL.");
    }
    return {
      paymentMethod: "paypal",
      paymentStatus: "pending",
      redirectUrl: approvalUrl.toString(),
      paymentProviderOrderId: body.id,
    };
  },
};

export async function capturePayPalOrder(
  paypalOrderId: string,
  orderNumber: string,
): Promise<PayPalCaptureResponse> {
  const token = await getPayPalAccessToken();
  const response = await fetch(
    `${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "PayPal-Request-Id": requestId("capture", orderNumber),
      },
      body: "{}",
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new Error(`PayPal could not capture payment (${response.status}).`);
  }
  return (await response.json()) as PayPalCaptureResponse;
}

export function paypalAmountToCents(value: string | undefined): number | null {
  if (!value || !/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}
