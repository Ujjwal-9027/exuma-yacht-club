import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";

describe("robots metadata", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("disallows indexing on non-production and preview deployments", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");

    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("disallows indexing in production unless explicitly enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "false");

    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("allows public production routes while excluding private workflows", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");

    expect(robots()).toMatchObject({
      rules: [{
        userAgent: "*",
        allow: "/",
        disallow: ["/cart", "/checkout", "/order", "/api", "/admin"],
      }],
    });
  });
});
