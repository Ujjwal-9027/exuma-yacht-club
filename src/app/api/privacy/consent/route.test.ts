import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/privacy/consent/route";
import { COOKIE_CONSENT_COOKIE_NAME } from "@/lib/cookie-consent";

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(body: unknown, origin = "https://example.test") {
  return new Request("https://example.test/api/privacy/consent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/privacy/consent", () => {
  it("stores first-party, HttpOnly consent with an expiry and no-store response", async () => {
    const response = await POST(
      request({ functional: true, analytics: false }),
    );
    const cookie = response.cookies.get(COOKIE_CONSENT_COOKIE_NAME);
    const payload = (await response.json()) as {
      consent: {
        policyVersion: string;
        decidedAt: string;
        categories: {
          essential: boolean;
          functional: boolean;
          analytics: boolean;
          marketing: boolean;
        };
      };
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.path).toBe("/");
    expect(cookie?.maxAge).toBe(183 * 24 * 60 * 60);
    expect(payload.consent.categories).toEqual({
      essential: true,
      functional: true,
      analytics: false,
      marketing: false,
    });
    expect(Number.isFinite(Date.parse(payload.consent.decidedAt))).toBe(true);
  });

  it("rejects cross-origin and invalid preference submissions", async () => {
    const crossOrigin = await POST(
      request(
        { functional: true, analytics: true },
        "https://attacker.example",
      ),
    );
    const invalid = await POST(
      request({ functional: true, analytics: false, marketing: true }),
    );

    expect(crossOrigin.status).toBe(403);
    expect(invalid.status).toBe(400);
  });

  it("stores analytics independently from functional preferences", async () => {
    const response = await POST(
      request({ functional: false, analytics: true }),
    );
    const payload = (await response.json()) as {
      consent: { categories: { functional: boolean; analytics: boolean } };
    };

    expect(response.status).toBe(200);
    expect(payload.consent.categories).toEqual(
      expect.objectContaining({ functional: false, analytics: true }),
    );
  });
});
