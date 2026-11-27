import type { Metadata } from "next";
import { site } from "@/lib/site";

type PageMetadataOptions = {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
};

export function createPageMetadata({
  title,
  description,
  path,
  image = "/opengraph-image.jpg",
  imageAlt = `${site.name} on Elizabeth Harbour in Great Exuma`,
}: PageMetadataOptions): Metadata {
  const canonicalUrl = new URL(path, site.url).toString();
  const imageUrl = new URL(image, site.url).toString();
  const socialTitle = `${title} · ${site.shortName}`;

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      siteName: site.name,
      title: socialTitle,
      description,
      images: [{ url: imageUrl, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [{ url: imageUrl, alt: imageAlt }],
    },
  };
}
