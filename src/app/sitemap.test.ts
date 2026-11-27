import { afterEach, describe, expect, it, vi } from "vitest";
import { site } from "@/lib/site";

const { getActiveProducts } = vi.hoisted(() => ({
  getActiveProducts: vi.fn(),
}));

vi.mock("@/lib/products", () => ({ getActiveProducts }));

import sitemap from "@/app/sitemap";

describe("sitemap metadata", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    getActiveProducts.mockReset();
    vi.restoreAllMocks();
  });

  it("omits all URLs unless production indexing is explicitly enabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");

    await expect(sitemap()).resolves.toEqual([]);
    expect(getActiveProducts).not.toHaveBeenCalled();
  });

  it("includes canonical public pages and only valid active product URLs", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const updatedAt = new Date("2026-02-01T00:00:00.000Z");
    getActiveProducts.mockResolvedValue([
      { slug: "eyc-cap", active: true, createdAt, updatedAt },
      { slug: "draft-item", active: false, createdAt },
      { slug: "invalid slug", active: true, createdAt },
    ]);

    const result = await sitemap();
    const urls = result.map(({ url }) => url);

    expect(urls).toContain(`${site.url}/`);
    expect(urls).toContain(`${site.url}/shop/eyc-cap`);
    expect(urls).not.toContain(`${site.url}/shop/draft-item`);
    expect(urls).not.toContain(`${site.url}/shop/invalid%20slug`);
    expect(urls).not.toContain(`${site.url}/order/EYC-PRIVATE`);
    expect(new Set(urls).size).toBe(urls.length);
    expect(
      result.find(({ url }) => url.endsWith("/shop/eyc-cap"))?.lastModified,
    ).toEqual(updatedAt);
  });

  it("surfaces product-catalog failures instead of returning an incomplete sitemap", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");
    const error = new Error("database unavailable");
    getActiveProducts.mockRejectedValue(error);
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(sitemap()).rejects.toBe(error);
  });
});
