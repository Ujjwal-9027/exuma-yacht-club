import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { site } from "@/lib/site";
import { CartProvider } from "@/components/cart-provider";
import { CookieConsentProvider } from "@/components/cookie-consent-provider";
import { JsonLd } from "@/components/json-ld";
import { SiteChrome } from "@/components/site-chrome";
import {
  COOKIE_CONSENT_COOKIE_NAME,
  parseCookieConsent,
} from "@/lib/cookie-consent";
import { getCookieConsentMaxAgeSeconds } from "@/lib/cookie-consent-config";
import { getPublicContactSettings } from "@/lib/managed-site";
import { getRobotsMetadata, isPublicIndexingEnabled } from "@/lib/seo-policy";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

const socialImage = "/opengraph-image.jpg";
const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
const bingVerification = process.env.BING_SITE_VERIFICATION?.trim();
const analyticsMeasurementId =
  process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID?.trim() ?? "";
const analyticsAvailable =
  isPublicIndexingEnabled() &&
  process.env.NEXT_PUBLIC_ANALYTICS_ENABLED === "true" &&
  /^G-[A-Z0-9]+$/.test(analyticsMeasurementId);

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — George Town, Exuma, Bahamas`,
    template: `%s · ${site.shortName}`,
  },
  description: site.description,
  alternates: { canonical: "/" },
  robots: getRobotsMetadata(),
  verification: {
    google: googleVerification || undefined,
    other: bingVerification
      ? { "msvalidate.01": bingVerification }
      : undefined,
  },
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.name,
    title: `${site.name} — George Town, Exuma, Bahamas`,
    description: site.description,
    images: [
      {
        url: socialImage,
        width: 1200,
        height: 630,
        alt: "Aerial view of the marina at Exuma Yacht Club on Elizabeth Harbour",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — George Town, Exuma, Bahamas`,
    description: site.description,
    images: [socialImage],
  },
};

function BusinessJsonLd() {
  const organizationId = new URL("#organization", site.url).toString();
  const marinaId = new URL("#marina", site.url).toString();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: site.name,
        url: site.url,
        logo: new URL("/logo/EYCflag.webp", site.url).toString(),
        email: site.email.label,
        telephone: site.phone.href.replace("tel:", ""),
      },
      {
        "@type": "LocalBusiness",
        "@id": marinaId,
        name: site.name,
        description: site.description,
        url: site.url,
        telephone: site.phone.href.replace("tel:", ""),
        email: site.email.label,
        address: {
          "@type": "PostalAddress",
          streetAddress: site.address.street,
          addressLocality: "George Town",
          addressRegion: "Exuma",
          addressCountry: "BS",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: site.coordinates.lat,
          longitude: site.coordinates.lng,
        },
        image: new URL(socialImage, site.url).toString(),
        parentOrganization: { "@id": organizationId },
      },
    ],
  };
  return <JsonLd data={data} />;
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [contactSettings, cookieStore] = await Promise.all([
    getPublicContactSettings(),
    cookies(),
  ]);
  const initialConsent = parseCookieConsent(
    cookieStore.get(COOKIE_CONSENT_COOKIE_NAME)?.value,
    undefined,
    getCookieConsentMaxAgeSeconds(),
  );
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${playfair.variable}`}
    >
      <body className="bg-ivory-50 text-ink-900 antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to content
        </a>
        <CookieConsentProvider
          initialConsent={initialConsent}
          analyticsAvailable={analyticsAvailable}
          analyticsMeasurementId={
            analyticsAvailable ? analyticsMeasurementId : ""
          }
        >
          <CartProvider>
            <SiteChrome contactSettings={contactSettings}>
              {children}
            </SiteChrome>
          </CartProvider>
          <BusinessJsonLd />
        </CookieConsentProvider>
      </body>
    </html>
  );
}
