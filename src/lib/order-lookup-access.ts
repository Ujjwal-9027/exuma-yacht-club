import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order } from "@/db/schema";

export const ORDER_LOOKUP_COOKIE = "eyc_orders_lookup";
export const ORDER_LOOKUP_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

type OrderLookupPayload = { email: string; expiresAt: number };

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is required for order lookup.");
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function createOrderLookupToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.trim().toLowerCase(),
      expiresAt: Date.now() + ORDER_LOOKUP_COOKIE_MAX_AGE * 1000,
    } satisfies OrderLookupPayload),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function getOrderLookupEmail(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  try {
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<OrderLookupPayload>;
    if (
      typeof data.email !== "string" ||
      typeof data.expiresAt !== "number" ||
      data.expiresAt <= Date.now()
    ) return null;
    return data.email.toLowerCase();
  } catch {
    return null;
  }
}

export function hasOrderLookupAccess(
  order: Order,
  token: string | undefined,
): boolean {
  const email = getOrderLookupEmail(token);
  return Boolean(email && email === order.email.trim().toLowerCase());
}
