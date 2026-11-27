"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, ShoppingBag, TriangleAlert } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { useCartLines } from "@/components/cart-view";
import { formatMoney } from "@/lib/format";
import { PayPalButtons } from "@/components/paypal-buttons";
import { PayPalCheckoutButtons } from "@/components/paypal-checkout-buttons";
import type { DeliverySpeed, ShippingQuote } from "@/lib/shipping";

function isUnitedStatesCountry(country: string): boolean {
  return ["us", "usa", "united states", "united states of america"].includes(
    country.trim().toLowerCase(),
  );
}

export function CheckoutForm({
  paymentProvider,
  paypalClientId,
}: {
  paymentProvider: string;
  paypalClientId?: string;
}) {
  const demoPaymentsEnabled =
    paymentProvider === "manual" && process.env.NODE_ENV !== "production";
  const onlinePaymentEnabled = paymentProvider === "stripe" || paymentProvider === "paypal";
  const router = useRouter();
  const { items, clear, hydrated } = useCart();
  const { lines, subtotal, error: catalogError } = useCartLines();
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fulfillment, setFulfillment] = useState<"pickup" | "ship">("pickup");
  const [deliverySpeed, setDeliverySpeed] = useState<DeliverySpeed>("standard");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingAddressLine2, setShippingAddressLine2] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingRegion, setShippingRegion] = useState("");
  const [shippingPostalCode, setShippingPostalCode] = useState("");
  const [shippingCountry, setShippingCountry] = useState("");
  const [shippingMethodId, setShippingMethodId] = useState("");
  const [shippingQuote, setShippingQuote] = useState<ShippingQuote | null>(null);
  const [shippingQuoteStatus, setShippingQuoteStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [shippingQuoteRetry, setShippingQuoteRetry] = useState(0);
  const [paypalResetKey, setPaypalResetKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const shippingQuoteRequestRef = useRef(0);
  const shippingQuoteAbortRef = useRef<AbortController | null>(null);
  const resetPayPal = () => setPaypalResetKey((value) => value + 1);
  const deliveryAddress = {
    addressLine1: shippingAddressLine1,
    addressLine2: shippingAddressLine2,
    city: shippingCity,
    region: shippingRegion,
    postalCode: shippingPostalCode,
    country: shippingCountry,
  };
  const isUnitedStatesAddress = isUnitedStatesCountry(shippingCountry);
  function invalidateShippingAddress() {
    shippingQuoteRequestRef.current += 1;
    shippingQuoteAbortRef.current?.abort();
    shippingQuoteAbortRef.current = null;
    setShippingMethodId("");
    setShippingQuote(null);
    setShippingQuoteStatus("idle");
    setErrors({});
    resetPayPal();
  }

  useEffect(() => {
    let cancelled = false;
    const requestId = ++shippingQuoteRequestRef.current;
    shippingQuoteAbortRef.current?.abort();
    shippingQuoteAbortRef.current = null;
    const address = fulfillment === "ship" ? {
      addressLine1: shippingAddressLine1,
      addressLine2: shippingAddressLine2,
      city: shippingCity,
      region: shippingRegion,
      postalCode: shippingPostalCode,
      country: shippingCountry,
    } : null;
    const isUs = isUnitedStatesCountry(address?.country ?? "");
    if (fulfillment === "ship" && (
      !address?.addressLine1 ||
      !address.city ||
      !address.country ||
      (isUs && (!address.region || !address.postalCode))
    )) {
      queueMicrotask(() => {
        if (!cancelled) {
          setShippingQuote(null);
          setShippingQuoteStatus("idle");
          setShippingMethodId("");
        }
      });
      return;
    }
    const controller = new AbortController();
    shippingQuoteAbortRef.current = controller;
    const timer = window.setTimeout(() => {
      setShippingQuote(null);
      setShippingQuoteStatus("loading");
      void fetch("/api/shipping/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fulfillment, subtotalCents: subtotal, address }),
        signal: controller.signal,
      }).then((response) => {
        if (!response.ok) throw new Error("Shipping quote request failed.");
        return response.json();
      }).then((body: { quote?: ShippingQuote }) => {
        if (cancelled || requestId !== shippingQuoteRequestRef.current) return;
        if (!body.quote || !Array.isArray(body.quote.methods)) {
          throw new Error("The shipping quote returned an invalid response.");
        }
        const quote = body.quote;
        setShippingQuote(quote);
        setShippingQuoteStatus("ready");
        setShippingMethodId((current) =>
          quote?.methods.some((method) => method.id === current)
            ? current
            : quote?.methods[0]?.id ?? "",
        );
      }).catch(() => {
        if (!cancelled && requestId === shippingQuoteRequestRef.current) {
          setShippingQuote(null);
          setShippingQuoteStatus("error");
          setShippingMethodId("");
        }
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
      if (shippingQuoteAbortRef.current === controller) {
        shippingQuoteAbortRef.current = null;
      }
    };
  }, [fulfillment, shippingAddressLine1, shippingAddressLine2, shippingCity, shippingRegion, shippingPostalCode, shippingCountry, subtotal, shippingQuoteRetry]);

  useEffect(() => () => {
    shippingQuoteRequestRef.current += 1;
    shippingQuoteAbortRef.current?.abort();
  }, []);
  const freeLocalDeliveryMethod =
    fulfillment === "ship" &&
    isUnitedStatesAddress &&
    shippingQuote?.localDeliveryEligibility === "eligible"
      ? shippingQuote?.methods.find(
          (method) => method.id === "miami_local" && method.feeCents === 0,
        ) ?? null
      : null;
  const effectiveShippingMethodId = freeLocalDeliveryMethod
    ? freeLocalDeliveryMethod.id
    : shippingMethodId;
  const selectedShippingMethod =
    shippingQuote?.methods.find((method) => method.id === effectiveShippingMethodId) ?? null;
  const shippingFeeCents = selectedShippingMethod?.feeCents ?? null;
  const taxCents = shippingQuote?.taxCents ?? 0;
  const additionalFeeCents = shippingQuote?.additionalFeeCents ?? 0;
  const checkoutTotalCents =
    (shippingQuote?.subtotalCents ?? subtotal) +
    (shippingFeeCents ?? 0) +
    taxCents +
    additionalFeeCents;
  const paymentSelectionValid =
    fulfillment === "pickup"
      ? shippingQuote?.methods.some((method) => method.id === "store_pickup") === true
      : selectedShippingMethod !== null;

  function getCheckoutPayload() {
    const form = formRef.current;
    if (!form) return null;
    const data = new FormData(form);

    const nextErrors: Record<string, string> = {};
    const customerName = String(data.get("customerName") || "").trim();
    const email = String(data.get("email") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const shippingAddress =
      fulfillment === "ship"
        ? {
            recipientName: String(data.get("recipientName") || "").trim(),
            addressLine1: String(data.get("addressLine1") || "").trim(),
            addressLine2: String(data.get("addressLine2") || "").trim(),
            city: String(data.get("city") || "").trim(),
            region: String(data.get("region") || "").trim(),
            postalCode: String(data.get("postalCode") || "").trim(),
            country: String(data.get("country") || "").trim(),
          }
        : null;
    if (!customerName) nextErrors.customerName = "Please enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      nextErrors.email = "Please enter a valid email address.";
    if (fulfillment === "ship" && !phone)
      nextErrors.phone = "Please enter a phone number for delivery.";
    if (fulfillment === "ship") {
      if (!shippingAddress?.recipientName)
        nextErrors.recipientName = "Please enter the shipping recipient's name.";
      if (!shippingAddress?.addressLine1)
        nextErrors.addressLine1 = "Please enter your street address.";
      if (!shippingAddress?.city) nextErrors.city = "Please enter your city.";
      if (!shippingAddress?.country)
        nextErrors.country = "Please enter your country.";
      if (shippingAddress) {
        const isUs = isUnitedStatesCountry(shippingAddress.country);
        if (isUs && !shippingAddress.region)
          nextErrors.region = "Please enter your state.";
        if (isUs && !shippingAddress.postalCode)
          nextErrors.postalCode = "Please enter your ZIP code.";
      }
      if (!effectiveShippingMethodId)
        nextErrors.shippingMethodId = "Please select a valid shipping method.";
      else if (!shippingQuote?.methods.some((method) => method.id === effectiveShippingMethodId))
        nextErrors.shippingMethodId = "Please recalculate and select a valid shipping method.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return null;

    if (items.length === 0) {
      setStatus("error");
      setError("Your cart is empty — add something from the shop first.");
      return null;
    }

    return {
      customerName,
      email,
      phone,
      notes: String(data.get("notes") || ""),
      fulfillment,
      deliverySpeed: effectiveShippingMethodId === "miami_local" ? "standard" : deliverySpeed,
      shippingMethodId: effectiveShippingMethodId,
      shippingAddress,
      companyWebsite: String(data.get("companyWebsite") || ""),
      items: items.map((i) => ({
        slug: i.slug,
        size: i.size,
        color: i.color,
        qty: i.qty,
      })),
    };
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = getCheckoutPayload();
    if (!payload) return;

    setStatus("submitting");
    setError("");

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        orderNumber?: string;
        redirectUrl?: string | null;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.orderNumber) {
        setStatus("error");
        setError(
          body.error ||
            "We couldn't place your order just now. Please try again — your cart is unchanged.",
        );
        return;
      }
      // Hosted gateways return a secure payment URL. The default "manual"
      // provider never redirects.
      if (body.redirectUrl) {
        window.location.href = body.redirectUrl;
        return;
      }
      clear();
      router.push(`/order/${body.orderNumber}`);
    } catch {
      setStatus("error");
      setError(
        "A network error stopped your order from being placed. Please try again — your cart is unchanged.",
      );
    }
  }

  if (hydrated && items.length === 0 && status !== "submitting") {
    return (
      <div className="flex flex-col items-center border border-sand-300 bg-white px-6 py-20 text-center">
        <ShoppingBag
          className="h-10 w-10 text-gold-600"
          strokeWidth={1.4}
          aria-hidden="true"
        />
        <h2 className="mt-5 font-display text-2xl text-navy-900">
          Nothing to check out yet
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-500">
          Your cart is empty. Add items from the gift shop and return here to
          place your order.
        </p>
        <Link
          href="/shop"
          className="mt-8 border border-navy-900 bg-navy-900 px-7 py-3.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ivory-50 transition-colors hover:bg-transparent hover:text-navy-900"
        >
          Browse the Shop
        </Link>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-12">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        aria-busy={status === "submitting"}
        className="border border-sand-300 bg-white p-6 sm:p-10 lg:col-span-7"
      >
        <h2 className="font-display text-2xl text-navy-900">Your details</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          We&apos;ll confirm your order by email and prepare it for pickup or
          delivery.
        </p>

        <div className="hidden" aria-hidden="true">
          <label>
            Company website
            <input
              type="text"
              name="companyWebsite"
              tabIndex={-1}
              autoComplete="off"
            />
          </label>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="customerName" className="field-label">
              Full name <span className="text-gold-600">*</span>
            </label>
            <input
              id="customerName"
              name="customerName"
              type="text"
              autoComplete="name"
              required
              maxLength={120}
              className="field"
              aria-invalid={!!errors.customerName}
            />
            {errors.customerName && (
              <p className="mt-1.5 text-xs text-[#b3402e]">
                {errors.customerName}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="email" className="field-label">
              Email address <span className="text-gold-600">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={160}
              className="field"
              aria-invalid={!!errors.email}
            />
            {errors.email && (
              <p className="mt-1.5 text-xs text-[#b3402e]">{errors.email}</p>
            )}
          </div>
          <div>
            <label htmlFor="phone" className="field-label">
              Phone / WhatsApp {fulfillment === "ship" && <span className="text-gold-600">*</span>}
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={40}
              required={fulfillment === "ship"}
              className="field"
            />
            {errors.phone && (
              <p className="mt-1.5 text-xs text-[#b3402e]">{errors.phone}</p>
            )}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="notes" className="field-label">
              Notes for the gift shop
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={1000}
              placeholder="Expected pickup date, boat name, or anything else we should know."
              className="field resize-y"
            />
          </div>
        </div>

        {fulfillment === "ship" && (
          <fieldset className="mt-8 border-t border-sand-200 pt-8">
            <legend className="font-display text-2xl text-navy-900">
              Shipping address
            </legend>
            <p className="mt-2 text-sm leading-relaxed text-ink-500">
              Complimentary local delivery available within our designated Miami Beach delivery area.
            </p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="recipientName" className="field-label">
                  Shipping recipient <span className="text-gold-600">*</span>
                </label>
                <input
                  id="recipientName"
                  name="recipientName"
                  type="text"
                  autoComplete="shipping name"
                  maxLength={120}
                  className="field"
                  aria-invalid={!!errors.recipientName}
                  required
                />
                {errors.recipientName && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">
                    {errors.recipientName}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="addressLine1" className="field-label">
                  Street address <span className="text-gold-600">*</span>
                </label>
                <input
                  id="addressLine1"
                  name="addressLine1"
                  type="text"
                  autoComplete="address-line1"
                  maxLength={160}
                  className="field"
                  aria-invalid={!!errors.addressLine1}
                  required
                  onChange={(event) => {
                    setShippingAddressLine1(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
                {errors.addressLine1 && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">
                    {errors.addressLine1}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="addressLine2" className="field-label">
                  Apartment, suite, unit, etc.
                </label>
                <input
                  id="addressLine2"
                  name="addressLine2"
                  type="text"
                  autoComplete="address-line2"
                  maxLength={160}
                  className="field"
                  onChange={(event) => {
                    setShippingAddressLine2(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
              </div>
              <div>
                <label htmlFor="city" className="field-label">
                  City / town <span className="text-gold-600">*</span>
                </label>
                <input
                  id="city"
                  name="city"
                  type="text"
                  autoComplete="address-level2"
                  maxLength={100}
                  className="field"
                  aria-invalid={!!errors.city}
                  required
                  onChange={(event) => {
                    setShippingCity(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
                {errors.city && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">{errors.city}</p>
                )}
              </div>
              <div>
                <label htmlFor="region" className="field-label">
                  State / province / region {isUnitedStatesAddress && <span className="text-gold-600">*</span>}
                </label>
                <input
                  id="region"
                  name="region"
                  type="text"
                  autoComplete="address-level1"
                  maxLength={100}
                  className="field"
                  required={isUnitedStatesAddress}
                  onChange={(event) => {
                    setShippingRegion(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
                {errors.region && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">{errors.region}</p>
                )}
              </div>
              <div>
                <label htmlFor="postalCode" className="field-label">
                  Postal / ZIP code {isUnitedStatesAddress && <span className="text-gold-600">*</span>}
                </label>
                <input
                  id="postalCode"
                  name="postalCode"
                  type="text"
                  autoComplete="postal-code"
                  maxLength={30}
                  className="field"
                  required={isUnitedStatesAddress}
                  onChange={(event) => {
                    setShippingPostalCode(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
                {errors.postalCode && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">{errors.postalCode}</p>
                )}
              </div>
              <div>
                <label htmlFor="country" className="field-label">
                  Country <span className="text-gold-600">*</span>
                </label>
                <input
                  id="country"
                  name="country"
                  type="text"
                  autoComplete="country-name"
                  maxLength={100}
                  className="field"
                  aria-invalid={!!errors.country}
                  required
                  onChange={(event) => {
                    setShippingCountry(event.target.value);
                    invalidateShippingAddress();
                  }}
                />
                {errors.country && (
                  <p className="mt-1.5 text-xs text-[#b3402e]">
                    {errors.country}
                  </p>
                )}
              </div>
            </div>
            <fieldset className="mt-6 border-t border-sand-200 pt-6">
              <legend className="field-label">Shipping method</legend>
              {(!selectedShippingMethod || shippingFeeCents === null) && (
                <p className="mb-3 text-sm font-semibold text-navy-900">
                  {shippingQuoteStatus === "loading"
                    ? "Calculating shipping options…"
                    : "Shipping: Calculated at checkout"}
                </p>
              )}
              {freeLocalDeliveryMethod ? (
                <div className="flex items-start gap-3 border border-navy-900 bg-ivory-100 p-4">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-800" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-navy-900">
                      Free Local Delivery
                    </span>
                    <span className="mt-1 block text-xs text-ink-500">
                      Complimentary · $0.00
                    </span>
                    <span className="mt-1 block text-xs text-ink-500">
                      Estimated delivery: {freeLocalDeliveryMethod.estimatedDelivery}
                    </span>
                  </span>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {shippingQuote?.methods.map((method) => (
                    <label key={method.id} className={`flex cursor-pointer items-start gap-3 border p-4 ${shippingMethodId === method.id ? "border-navy-900 bg-ivory-100" : "border-sand-300 bg-white"}`}>
                      <input type="radio" name="shippingMethodId" value={method.id} checked={shippingMethodId === method.id} onChange={() => { setShippingMethodId(method.id); setDeliverySpeed(method.id === "usps_priority" ? "priority" : "standard"); resetPayPal(); }} className="mt-1 accent-navy-900" />
                      <span>
                        <span className="block text-sm font-semibold text-navy-900">
                          {method.id === "miami_local" && method.feeCents === 0
                            ? "Free Local Delivery"
                            : method.name}
                        </span>
                        <span className="mt-1 block text-xs text-ink-500">
                          {method.id === "miami_local" && method.feeCents === 0
                            ? "$0.00"
                            : method.feeCents === 0
                              ? "FREE"
                              : formatMoney(method.feeCents)}
                          {" · "}{method.estimatedDelivery}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {shippingQuoteStatus === "error" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3" role="alert">
                  <p className="text-sm text-[#8f3526]">
                    Shipping options are temporarily unavailable. Please try again.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShippingQuoteRetry((value) => value + 1)}
                    className="text-sm font-semibold text-navy-900 underline underline-offset-4"
                  >
                    Retry shipping calculation
                  </button>
                </div>
              )}
              {shippingQuoteStatus === "ready" && shippingQuote?.methods.length === 0 && (
                <p className="mt-3 text-sm text-ink-600" role="status">
                  {!isUnitedStatesAddress
                    ? "International shipping is not currently available for this destination. Please contact us for assistance."
                    : shippingQuote.localDeliveryEligibility === "invalid_address"
                      ? shippingQuote.localDeliveryMessage
                      : "Shipping is not currently available for this address. Please contact us for assistance."}
                </p>
              )}
              {isUnitedStatesAddress &&
                shippingQuoteStatus === "ready" &&
                shippingQuote?.localDeliveryEligibility !== "eligible" &&
                shippingQuote?.methods.some((method) =>
                  method.id === "usps_ground" || method.id === "usps_priority",
                ) && (
                  <p className="mt-3 text-sm text-ink-500" role="status">
                    {shippingQuote.localDeliveryMessage}
                  </p>
                )}
              {shippingQuoteStatus === "idle" && !shippingQuote && (
                <p className="mt-3 text-xs text-ink-500">
                  Enter a complete address to calculate eligible shipping methods.
                </p>
              )}
            </fieldset>
          </fieldset>
        )}

        {/* Delivery options */}
        <fieldset className="mt-8">
          <legend className="field-label">Delivery option</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                fulfillment === "pickup"
                  ? "border-navy-900 bg-ivory-100"
                  : "border-sand-300 bg-white hover:border-navy-800"
              }`}
            >
              <input
                type="radio"
                name="fulfillment"
                value="pickup"
                checked={fulfillment === "pickup"}
                onChange={() => {
                  setFulfillment("pickup");
                  invalidateShippingAddress();
                  resetPayPal();
                }}
                className="mt-1 accent-navy-900"
              />
              <span>
                <span className="block text-sm font-semibold text-navy-900">
                  Collect at the dock
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-ink-500">
                Free — {shippingQuote?.pickupAddress || "Queen's Highway, George Town, The Bahamas"}
                {shippingQuote?.pickupInstructions ? ` · ${shippingQuote.pickupInstructions}` : ""}
                </span>
              </span>
            </label>
            <label
              className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                fulfillment === "ship"
                  ? "border-navy-900 bg-ivory-100"
                  : "border-sand-300 bg-white hover:border-navy-800"
              }`}
            >
              <input
                type="radio"
                name="fulfillment"
                value="ship"
                checked={fulfillment === "ship"}
                onChange={() => {
                  setFulfillment("ship");
                  invalidateShippingAddress();
                  resetPayPal();
                }}
                className="mt-1 accent-navy-900"
              />
              <span>
                <span className="block text-sm font-semibold text-navy-900">
                  Deliver to an address
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-ink-500">
                  Rates are calculated from your complete shipping address.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="mt-6 border border-sand-300 bg-ivory-100 p-5">
          <p className="text-sm leading-relaxed text-ink-700">
            <span className="font-semibold text-navy-900">Payment:</span>{" "}
            {demoPaymentsEnabled
              ? "This development-only payment simulation does not take or receive real payment."
              : paymentProvider === "paypal"
                ? "Pay securely through PayPal. Your payment is confirmed by PayPal before your order is marked paid."
                : paymentProvider === "stripe"
                  ? "You’ll continue to Stripe’s secure checkout page. Your order is marked paid only after Stripe confirms payment."
                  : "Payment is arranged at pickup; no online payment is taken."}{" "}
            Delivery fees are calculated from your address.{" "}
            <Link
              href="/shipping"
              className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-gold-600"
            >
              Shipping & returns
            </Link>
          </p>
        </div>
        {status === "error" && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 border border-[#e3c2bb] bg-[#fbf1ef] p-4 text-sm text-[#8f3526]"
          >
            <TriangleAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <p>{error}</p>
          </div>
        )}

        <div className="mt-8 border-t border-sand-200 pt-8">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-navy-900">
            {demoPaymentsEnabled ? "Demo payment flow" : "Payment"}
          </p>
          {demoPaymentsEnabled ? (
            <PayPalButtons
              key={paypalResetKey}
              getPayload={() => getCheckoutPayload()}
              totalCents={checkoutTotalCents}
              disabled={status === "submitting" || lines === null || !paymentSelectionValid}
              onComplete={(orderNumber) => {
                clear();
                router.push(`/order/${orderNumber}`);
              }}
              onError={(message) => {
                setStatus("error");
                setError(message);
              }}
            />
          ) : paymentProvider === "paypal" && paypalClientId ? (
            <PayPalCheckoutButtons
              key={paypalResetKey}
              clientId={paypalClientId}
              getPayload={getCheckoutPayload}
              totalCents={checkoutTotalCents}
              disabled={status === "submitting" || lines === null || !paymentSelectionValid}
              onComplete={(orderNumber) => {
                clear();
                router.push(`/order/${orderNumber}`);
              }}
              onError={(message) => {
                setStatus("error");
                setError(message);
              }}
              onCancel={() => {
                setStatus("error");
                setError("PayPal checkout was cancelled. Your order has not been paid.");
              }}
            />
          ) : (
            <button
              type="submit"
              disabled={status === "submitting" || lines === null || !paymentSelectionValid}
              className="inline-flex w-full items-center justify-center border border-navy-900 bg-navy-900 px-7 py-3.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ivory-50 transition-colors hover:bg-transparent hover:text-navy-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === "submitting"
                ? paymentProvider === "paypal"
                  ? "Connecting to PayPal…"
                  : "Placing order…"
                : paymentProvider === "paypal"
                  ? "Continue to PayPal"
                  : paymentProvider === "stripe"
                    ? "Pay Now"
                    : "Place order"}
            </button>
          )}
        </div>
      </form>

      {/* Summary */}
      <aside
        className="border border-sand-300 bg-white p-7 lg:col-span-5"
        aria-label="Order summary"
      >
        <h2 className="font-display text-xl text-navy-900">Your order</h2>
        {catalogError ? (
          <p role="alert" className="mt-4 text-sm text-[#8f3526]">
            We couldn&apos;t load the order summary. Please refresh.
          </p>
        ) : lines === null ? (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-ink-500"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading summary…
          </p>
        ) : (
          <>
            <ul className="mt-5 space-y-4">
              {lines.map((line) => (
                <li
                  key={`${line.product.slug}:${line.size ?? ""}:${line.color ?? ""}`}
                  className="flex items-baseline justify-between gap-4 text-sm"
                >
                  <span className="text-ink-700">
                    {line.product.name}
                    {line.size && (
                      <span className="text-ink-400"> · {line.size}</span>
                    )}
                    {line.color && (
                      <span className="text-ink-400"> · {line.color}</span>
                    )}
                    <span className="block text-xs text-ink-400">
                      Qty {line.qty}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-navy-900">
                    {formatMoney(line.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-6 space-y-2 border-t border-sand-200 pt-5 text-sm">
              <div className="flex justify-between text-ink-500">
                <span>Items</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              {fulfillment === "ship" && (
                <div className="flex justify-between text-ink-500">
                  <span>Delivery</span>
                  <span>
                    {shippingFeeCents === null
                      ? "Calculated at checkout"
                      : shippingFeeCents === 0
                      ? "Free"
                      : formatMoney(shippingFeeCents)}
                  </span>
                </div>
              )}
              {fulfillment === "pickup" && (
                <div className="flex justify-between text-ink-500">
                  <span>Pickup</span>
                  <span>{paymentSelectionValid ? "Free" : "Calculated at checkout"}</span>
                </div>
              )}
              {taxCents > 0 && (
                <div className="flex justify-between text-ink-500">
                  <span>Tax</span>
                  <span>{formatMoney(taxCents)}</span>
                </div>
              )}
              {additionalFeeCents > 0 && (
                <div className="flex justify-between text-ink-500">
                  <span>Additional fee</span>
                  <span>{formatMoney(additionalFeeCents)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-sand-200 pt-3">
                <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-navy-900">
                  {fulfillment === "pickup"
                    ? onlinePaymentEnabled ? "Total due now" : "Total due at pickup"
                    : "Order total"}
                </span>
                <span className="font-display text-xl text-navy-900">
                  {fulfillment === "ship" && shippingFeeCents === null
                    ? "Calculated at checkout"
                    : formatMoney(checkoutTotalCents)}
                </span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-ink-400">
              Prices in USD. Totals are verified again on the server when your
              order is placed.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
