import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { getEmailProvider } from "@/lib/email";
import { createOrderLookupToken, ORDER_LOOKUP_COOKIE, ORDER_LOOKUP_COOKIE_MAX_AGE } from "@/lib/order-lookup-access";
import { hashOrderAccessCode, verifyOrderAccessCode } from "@/lib/order-access";
import { EMAIL_RE, clean, clientKey, rateLimitDb } from "@/lib/server-utils";

type LookupBody = { action?: unknown; lookup?: unknown; code?: unknown };
const CODE_LIFETIME_MS = 10 * 60_000;
const GENERIC_REQUEST_MESSAGE = "If an order matches those details, we’ll email a one-time verification code.";
const INVALID_CODE_MESSAGE = "The verification code is invalid or expired.";

function isOrderNumber(value: string): boolean {
  return /^EYC-[A-Z0-9]+$/.test(value);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as LookupBody | null;
  if (body?.action !== "request" && body?.action !== "verify") {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const action = body.action;
  const lookup = clean(body.lookup, 160);
  const normalizedLookup = isOrderNumber(lookup)
    ? lookup.toUpperCase()
    : lookup.toLowerCase();
  const code = clean(body.code, 6);
  const targetKey = createHash("sha256").update(normalizedLookup).digest("hex");
  let stage = "initialization";

  try {
    stage = "client rate limit";
    if (!(await rateLimitDb(`order-lookup-${action}:${clientKey(request)}`, 10, 15 * 60_000))) {
      return NextResponse.json({ ok: false, error: "Too many attempts. Please try again later." }, { status: 429 });
    }
    stage = "lookup rate limit";
    if (
      !normalizedLookup ||
      !(await rateLimitDb(`order-lookup-target-${action}:${targetKey}`, action === "request" ? 3 : 5, 15 * 60_000))
    ) {
      return NextResponse.json({ ok: false, error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const validOrderNumber = isOrderNumber(normalizedLookup);
    const emailInput = validOrderNumber ? "" : normalizedLookup;
    stage = "order query";
    const matches = validOrderNumber
      ? [await db.getOrderByNumber(normalizedLookup)].filter((order) => order !== null)
      : EMAIL_RE.test(emailInput)
        ? await db.getOrdersByEmail(emailInput)
        : [];
    const order = matches[0] ?? null;

    if (action === "request") {
      if (order) {
        stage = "verification-code setup";
        const provider = getEmailProvider();
        if (provider.configured) {
          const verificationCode = String(randomInt(100_000, 1_000_000));
          const codeHash = await hashOrderAccessCode(verificationCode);
          await db.setOrderAccessCode(
            order.id,
            codeHash,
            new Date(Date.now() + CODE_LIFETIME_MS),
          );
          try {
            await provider.send({
              to: order.email,
              subject: "Your Exuma Yacht Club order lookup code",
              text: `Your one-time order lookup code is ${verificationCode}. It expires in 10 minutes.`,
              html: `<p>Your one-time order lookup code is <strong>${verificationCode}</strong>.</p><p>It expires in 10 minutes. If you did not request this code, you can ignore this email.</p>`,
            });
          } catch {
            console.error("Order lookup code delivery failed.");
          }
        }
      }
      return NextResponse.json({ ok: true, message: GENERIC_REQUEST_MESSAGE }, { status: 202 });
    }

    if (
      !order ||
      !order.customerAccessCodeHash ||
      !order.customerAccessCodeExpiresAt ||
      order.customerAccessCodeExpiresAt <= new Date() ||
      !/^\d{6}$/.test(code) ||
      !(await verifyOrderAccessCode(code, order.customerAccessCodeHash))
    ) {
      return NextResponse.json({ ok: false, error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    stage = "lookup-token creation";
    const lookupToken = createOrderLookupToken(order.email);
    stage = "verification-code consumption";
    const consumed = await db.consumeOrderLookupCode(
      order.id,
      order.customerAccessCodeHash,
      new Date(),
    );
    if (!consumed) {
      return NextResponse.json({ ok: false, error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(ORDER_LOOKUP_COOKIE, lookupToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ORDER_LOOKUP_COOKIE_MAX_AGE,
    });
    return response;
  } catch (error) {
    // Keep customer data, entered codes, and provider/database messages out of logs.
    const errorType = error instanceof Error ? error.name : typeof error;
    console.error("Order lookup failed at", stage, "(", errorType, ").");
    return NextResponse.json({ ok: false, error: "We couldn’t complete the order lookup. Please try again, or contact the shop if the issue continues." }, { status: 500 });
  }
}
