import { afterEach, describe, expect, it, vi } from "vitest";
import { getAppBaseUrl } from "@/lib/app-url";

describe("getAppBaseUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses localhost only outside production when no site URL is configured", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    expect(getAppBaseUrl()).toBe("http://localhost:3000");
  });

  it("requires a configured site URL in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    expect(() => getAppBaseUrl()).toThrow("NEXT_PUBLIC_SITE_URL is required in production.");
  });

  it("requires HTTPS in production and returns only the origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test/store");

    expect(getAppBaseUrl()).toBe("https://shop.example.test");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://shop.example.test");
    expect(() => getAppBaseUrl()).toThrow("NEXT_PUBLIC_SITE_URL must use HTTPS in production.");
  });
});
