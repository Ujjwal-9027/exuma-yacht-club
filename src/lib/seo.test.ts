import { afterEach, describe, expect, it, vi } from "vitest";
import { serializeJsonLd } from "@/components/json-ld";
import { createPageMetadata } from "@/lib/seo-metadata";
import {
  getRobotsMetadata,
  isPublicIndexingEnabled,
} from "@/lib/seo-policy";

describe("production SEO configuration", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps all environments noindex until approved production configuration", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");

    expect(isPublicIndexingEnabled()).toBe(false);
    expect(getRobotsMetadata()).toMatchObject({
      index: false,
      follow: false,
      googleBot: { index: false, follow: false },
    });
  });

  it("allows indexing only for explicitly approved Vercel production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ALLOW_SEARCH_INDEXING", "true");

    expect(isPublicIndexingEnabled()).toBe(true);
    expect(getRobotsMetadata()).toMatchObject({
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    });
  });

  it("creates canonical and social metadata on the approved origin", () => {
    const metadata = createPageMetadata({
      title: "Marina & Dockage",
      description: "Protected dockage in George Town, Great Exuma.",
      path: "/marina",
    });

    expect(metadata.alternates?.canonical).toBe("/marina");
    expect(metadata.openGraph).toMatchObject({
      url: "https://www.exumayachtclub.net/marina",
      siteName: "Exuma Yacht Club Resort and Marina",
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      images: [
        {
          url: "https://www.exumayachtclub.net/opengraph-image.jpg",
        },
      ],
    });
  });

  it("escapes JSON-LD script-breaking characters without changing its data", () => {
    const value = { name: "</script><script>alert(1)</script>" };
    const serialized = serializeJsonLd(value);

    expect(serialized).not.toContain("</script>");
    expect(JSON.parse(serialized)).toEqual(value);
  });
});
