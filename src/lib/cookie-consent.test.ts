import { describe, expect, it } from "vitest";
import {
  COOKIE_CONSENT_POLICY_VERSION,
  createCookieConsent,
  parseCookieConsent,
  serializeCookieConsent,
} from "@/lib/cookie-consent";

const decisionTime = new Date("2026-11-27T12:00:00.000Z");
const maxAgeSeconds = 183 * 24 * 60 * 60;

describe("cookie consent records", () => {
  it("round-trips saved category choices and policy metadata", () => {
    const record = createCookieConsent(
      { functional: true, analytics: false },
      decisionTime,
    );

    expect(
      parseCookieConsent(
        serializeCookieConsent(record),
        decisionTime.getTime(),
        maxAgeSeconds,
      ),
    ).toEqual({
      policyVersion: COOKIE_CONSENT_POLICY_VERSION,
      decidedAt: decisionTime.toISOString(),
      categories: {
        essential: true,
        functional: true,
        analytics: false,
        marketing: false,
      },
    });
  });

  it("rejects malformed, outdated, and expired consent", () => {
    const outdated = encodeURIComponent(
      JSON.stringify({
        ...createCookieConsent(
          { functional: false, analytics: false },
          decisionTime,
        ),
        policyVersion: "older-policy",
      }),
    );
    const current = serializeCookieConsent(
      createCookieConsent(
        { functional: false, analytics: false },
        decisionTime,
      ),
    );

    expect(parseCookieConsent("%broken", decisionTime.getTime())).toBeNull();
    expect(
      parseCookieConsent(outdated, decisionTime.getTime(), maxAgeSeconds),
    ).toBeNull();
    expect(
      parseCookieConsent(
        current,
        decisionTime.getTime() + maxAgeSeconds * 1000,
        maxAgeSeconds,
      ),
    ).toBeNull();
  });

  it("rejects consent timestamps from the future", () => {
    const future = serializeCookieConsent(
      createCookieConsent(
        { functional: false, analytics: false },
        new Date(decisionTime.getTime() + 1000),
      ),
    );

    expect(
      parseCookieConsent(future, decisionTime.getTime(), maxAgeSeconds),
    ).toBeNull();
  });
});
