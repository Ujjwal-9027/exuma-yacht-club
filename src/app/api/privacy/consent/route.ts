import { NextResponse } from "next/server";
import { z } from "zod";
import {
  COOKIE_CONSENT_COOKIE_NAME,
  createCookieConsent,
  serializeCookieConsent,
} from "@/lib/cookie-consent";
import { getCookieConsentMaxAgeSeconds } from "@/lib/cookie-consent-config";

const selectionSchema = z
  .object({
    functional: z.boolean(),
    analytics: z.boolean(),
  })
  .strict();

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const requestUrl = new URL(request.url);
      const host = request.headers.get("host");
      const forwardedProtocol = request.headers
        .get("x-forwarded-proto")
        ?.split(",")[0]
        .trim();
      const expectedOrigin = host
        ? new URL(
            `${forwardedProtocol ?? requestUrl.protocol.slice(0, -1)}://${host}`,
          ).origin
        : requestUrl.origin;
      if (new URL(origin).origin !== expectedOrigin) {
        return NextResponse.json(
          { ok: false, error: "Consent preferences must be sent from this site." },
          { status: 403 },
        );
      }
    } catch {
      return NextResponse.json(
        { ok: false, error: "The request origin is invalid." },
        { status: 400 },
      );
    }
  }

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    return NextResponse.json(
      { ok: false, error: "Consent preferences must be JSON." },
      { status: 415 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Consent preferences could not be read." },
      { status: 400 },
    );
  }

  const selection = selectionSchema.safeParse(body);
  if (!selection.success) {
    return NextResponse.json(
      { ok: false, error: "Consent preferences are invalid." },
      { status: 400 },
    );
  }

  const consent = createCookieConsent(selection.data);
  const response = NextResponse.json({ ok: true, consent });
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(
    COOKIE_CONSENT_COOKIE_NAME,
    serializeCookieConsent(consent),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: getCookieConsentMaxAgeSeconds(),
    },
  );

  return response;
}
