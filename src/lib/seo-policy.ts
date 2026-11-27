import type { Metadata } from "next";

export function isPublicIndexingEnabled(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV === "production" &&
    process.env.ALLOW_SEARCH_INDEXING === "true"
  );
}

export function getRobotsMetadata(): Metadata["robots"] {
  const index = isPublicIndexingEnabled();
  return {
    index,
    follow: index,
    googleBot: {
      index,
      follow: index,
    },
  };
}
