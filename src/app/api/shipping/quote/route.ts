import { NextResponse } from "next/server";
import { calculateShippingQuote, isCompleteShippingAddress } from "@/lib/shipping";
import type { ShippingAddress } from "@/db/schema";
import { clientKey, rateLimitDb } from "@/lib/server-utils";

export async function POST(req: Request) {
  try {
    if (!(await rateLimitDb(`shipping-quote:${clientKey(req)}`, 30, 60_000))) {
      return NextResponse.json({ ok: false, error: "Too many shipping checks. Please wait a moment and try again." }, { status: 429 });
    }
    const body = await req.json().catch(() => null) as {
      fulfillment?: unknown;
      subtotalCents?: unknown;
      discountCents?: unknown;
      address?: unknown;
    } | null;
    if (!body) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    const fulfillment = body.fulfillment === "pickup" ? "pickup" : "ship";
    const subtotalCents = Number(body.subtotalCents);
    if (!Number.isInteger(subtotalCents) || subtotalCents < 0) {
      return NextResponse.json({ ok: false, error: "Invalid subtotal." }, { status: 400 });
    }
    const discountCents = Number(body.discountCents ?? 0);
    const raw = body.address && typeof body.address === "object" ? body.address as Record<string, unknown> : null;
    const address: ShippingAddress | null = fulfillment === "ship" && raw ? {
      addressLine1: typeof raw.addressLine1 === "string" ? raw.addressLine1.trim().slice(0, 160) : "",
      addressLine2: typeof raw.addressLine2 === "string" ? raw.addressLine2.trim().slice(0, 160) || null : null,
      city: typeof raw.city === "string" ? raw.city.trim().slice(0, 100) : "",
      region: typeof raw.region === "string" ? raw.region.trim().slice(0, 100) || null : null,
      postalCode: typeof raw.postalCode === "string" ? raw.postalCode.trim().slice(0, 30) || null : null,
      country: typeof raw.country === "string" ? raw.country.trim().slice(0, 100) : "",
    } : null;
    if (fulfillment === "ship" && !isCompleteShippingAddress(address)) {
      return NextResponse.json({ ok: true, quote: { fulfillment, methods: [], taxCents: 0, additionalFeeCents: 0, subtotalCents: Math.max(0, subtotalCents - (Number.isFinite(discountCents) ? discountCents : 0)), pickupAddress: null, pickupInstructions: null, localDeliveryEligibility: "invalid_address", localDeliveryMessage: "We couldn't verify your delivery address. Please check the details and try again." } });
    }
    const quote = await calculateShippingQuote(
      fulfillment,
      address,
      subtotalCents,
      Number.isFinite(discountCents) ? discountCents : 0,
    );
    return NextResponse.json({ ok: true, quote }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Shipping quote failed:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ ok: false, error: "Shipping options are temporarily unavailable. Please try again." }, { status: 503 });
  }
}
