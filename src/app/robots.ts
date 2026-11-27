import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const isPublicProduction =
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV !== "preview" &&
    process.env.ALLOW_SEARCH_INDEXING === "true";

  if (!isPublicProduction) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/cart", "/checkout", "/order", "/api", "/admin"],
      },
    ],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
