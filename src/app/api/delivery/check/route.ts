import { NextResponse } from "next/server";
import type { ShippingAddress } from "@/db/schema";
import { calculateShippingQuote, isCompleteShippingAddress } from "@/lib/shipping";
import { clientKey, rateLimitDb } from "@/lib/server-utils";

const INVALID_ADDRESS_MESSAGE =
  "We couldn't verify your delivery address. Please check the details and try again.";
const OUTSIDE_AREA_MESSAGE =
  "Your address is outside the complimentary local delivery area. USPS shipping options are available below.";

function response(
  eligibleForFreeDelivery: boolean,
  deliveryFee: number | null,
  deliveryAvailable: boolean,
  customerMessage: string,
  status = 200,
) {
  return NextResponse.json(
    { eligibleForFreeDelivery, deliveryFee, deliveryAvailable, customerMessage },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  let stage = "rate_limit";
  try {
    if (!(await rateLimitDb(`delivery-check:${clientKey(req)}`, 10, 60_000))) {
      return response(
        false,
        null,
        false,
        "Too many delivery checks. Please wait a moment and try again.",
        429,
      );
    }

    const body = await req.json().catch(() => null) as { address?: unknown } | null;
    const raw = body?.address && typeof body.address === "object"
      ? body.address as Record<string, unknown>
      : null;
    const address: ShippingAddress | null = raw ? {
      addressLine1: typeof raw.addressLine1 === "string" ? raw.addressLine1.trim().slice(0, 160) : "",
      addressLine2: typeof raw.addressLine2 === "string" ? raw.addressLine2.trim().slice(0, 160) || null : null,
      city: typeof raw.city === "string" ? raw.city.trim().slice(0, 100) : "",
      region: typeof raw.region === "string" ? raw.region.trim().slice(0, 100) || null : null,
      postalCode: typeof raw.postalCode === "string" ? raw.postalCode.trim().slice(0, 30) || null : null,
      country: typeof raw.country === "string" ? raw.country.trim().slice(0, 100) : "",
    } : null;

    if (!isCompleteShippingAddress(address)) {
      return response(false, null, false, INVALID_ADDRESS_MESSAGE, 400);
    }

    stage = "shipping_quote";
    const quote = await calculateShippingQuote("ship", address, 0);
    if (quote.localDeliveryEligibility === "not_configured") {
      return response(
        false,
        null,
        false,
        "Local delivery is not configured. Please contact us for delivery options.",
        503,
      );
    }
    if (quote.localDeliveryEligibility === "provider_error") {
      return response(
        false,
        null,
        false,
        "Local delivery checks are temporarily unavailable. Please try again.",
        503,
      );
    }
    if (quote.localDeliveryEligibility === "invalid_address") {
      return response(false, null, false, INVALID_ADDRESS_MESSAGE, 422);
    }

    const localMethod = quote.methods.find((method) => method.id === "miami_local");
    const eligibleForFreeDelivery =
      quote.localDeliveryEligibility === "eligible" && localMethod?.feeCents === 0;
    const deliveryAvailable = eligibleForFreeDelivery;
    const deliveryFee = eligibleForFreeDelivery ? 0 : null;
    return response(
      eligibleForFreeDelivery,
      deliveryFee,
      deliveryAvailable,
      eligibleForFreeDelivery ? "Great news! Your address qualifies for FREE local delivery." : OUTSIDE_AREA_MESSAGE,
    );
  } catch (error) {
    console.error(
      "Delivery check failed at:",
      stage,
      error instanceof Error ? error.name : "Unknown error",
    );
    return response(
      false,
      null,
      false,
      "Local delivery checks are temporarily unavailable. Please try again.",
      503,
    );
  }
}
