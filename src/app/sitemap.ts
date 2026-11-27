import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { getActiveProducts } from "@/lib/products";
import { rooms } from "@/data/rooms";
import { isPublicIndexingEnabled } from "@/lib/seo-policy";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isPublicIndexingEnabled()) return [];

  const staticRoutes = [
    "",
    "/marina",
    "/stay",
    "/dining",
    "/shop",
    "/gallery",
    "/about",
    "/faq",
    "/destination",
    "/attractions",
    "/getting-here",
    "/contact",
    "/privacy",
    "/terms",
    "/shipping",
    "/booking-cancellation",
  ].map((path) => ({
    url: new URL(path || "/", site.url).toString(),
    changeFrequency: "monthly" as const,
    priority: path === "" ? 1 : path === "/shop" || path === "/marina" ? 0.9 : 0.7,
  }));

  const roomRoutes: MetadataRoute.Sitemap = rooms.map((room) => ({
    url: `${site.url}/stay/${room.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.65,
  }));

  let productRoutes: MetadataRoute.Sitemap = [];
  try {
    const products = await getActiveProducts();
    productRoutes = products
      .filter(
        (product) =>
          product.active &&
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug),
      )
      .map((product) => ({
        url: `${site.url}/shop/${encodeURIComponent(product.slug)}`,
        lastModified: product.updatedAt ?? product.createdAt,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      }));
  } catch (error) {
    console.error(
      "Sitemap product catalog unavailable.",
      error instanceof Error ? error.name : "Unknown error",
    );
    throw error;
  }

  const uniqueRoutes = new Map(
    [...staticRoutes, ...roomRoutes, ...productRoutes].map((route) => [
      route.url,
      route,
    ]),
  );
  return [...uniqueRoutes.values()];
}
