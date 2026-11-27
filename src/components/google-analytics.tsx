"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type AnalyticsParameter =
  | string
  | number
  | boolean
  | AnalyticsParameter[]
  | { [key: string]: AnalyticsParameter };

type ConversionEvent =
  | "purchase"
  | "generate_lead"
  | "booking_outbound_click";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (command: string, ...args: unknown[]) => void;
    eycAnalyticsAllowed?: boolean;
  }
}

const deniedConsent = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
  functionality_storage: "denied",
  personalization_storage: "denied",
  security_storage: "granted",
} as const;

function clearGoogleAnalyticsCookies() {
  if (typeof document === "undefined") return;
  const domains = [undefined, window.location.hostname];
  if (window.location.hostname === "www.exumayachtclub.net") {
    domains.push("exumayachtclub.net");
  }
  const cookieNames = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=")[0]?.trim())
    .filter((name): name is string => Boolean(name));

  for (const name of cookieNames) {
    if (!/^(_ga(?:_|$)|_gid$|_gat(?:_|$)|_gac_)/.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${
        domain ? `; Domain=${domain}` : ""
      }${window.location.protocol === "https:" ? "; Secure" : ""}`;
    }
  }
}

export function disableGoogleAnalytics() {
  if (typeof window === "undefined") return;
  window.eycAnalyticsAllowed = false;
  window.gtag?.("consent", "update", deniedConsent);
  document.getElementById("eyc-ga4-script")?.remove();
  window.gtag = undefined;
  window.dataLayer = undefined;
  clearGoogleAnalyticsCookies();
}

export function trackConversion(
  event: ConversionEvent,
  parameters: Record<string, AnalyticsParameter>,
): boolean {
  if (
    typeof window === "undefined" ||
    window.eycAnalyticsAllowed !== true ||
    !window.gtag
  ) {
    return false;
  }
  window.gtag("event", event, parameters);
  return true;
}

function shouldTrackPageView(pathname: string): boolean {
  return (
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/checkout") &&
    !pathname.startsWith("/order/") &&
    !pathname.startsWith("/order-lookup")
  );
}

export function GoogleAnalytics({
  measurementId,
  functionalConsent,
}: {
  measurementId: string;
  functionalConsent: boolean;
}) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    window.dataLayer = [];
    window.gtag = (...args) => {
      window.dataLayer?.push(args);
    };
    window.eycAnalyticsAllowed = true;
    window.gtag("consent", "default", deniedConsent);
    window.gtag("consent", "update", {
      ...deniedConsent,
      analytics_storage: "granted",
    });
    window.gtag("js", new Date());
    window.gtag("config", measurementId, { send_page_view: false });

    const script = document.createElement("script");
    script.id = "eyc-ga4-script";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.onload = () => {
      if (!active) return;
      setReady(true);
      window.dispatchEvent(new Event("eyc-analytics-ready"));
    };
    script.onerror = () => {
      if (!active) return;
      console.error("Google Analytics failed to load; analytics events are disabled.");
      disableGoogleAnalytics();
    };
    document.head.appendChild(script);

    return () => {
      active = false;
      disableGoogleAnalytics();
    };
  }, [measurementId]);

  useEffect(() => {
    if (!window.gtag || window.eycAnalyticsAllowed !== true) return;
    window.gtag("consent", "update", {
      functionality_storage: functionalConsent ? "granted" : "denied",
    });
  }, [functionalConsent]);

  useEffect(() => {
    if (
      !ready ||
      !pathname ||
      !shouldTrackPageView(pathname) ||
      !window.gtag ||
      !window.eycAnalyticsAllowed
    ) {
      return;
    }
    window.gtag("event", "page_view", { page_path: pathname });
  }, [pathname, ready]);

  return null;
}

export function PurchaseConversion({
  orderNumber,
  amountCents,
  currency,
  items,
}: {
  orderNumber: string;
  amountCents: number;
  currency: string;
  items: { slug: string; name: string; priceCents: number; qty: number }[];
}) {
  const tracked = useRef(false);

  useEffect(() => {
    const sendPurchase = () => {
      if (tracked.current) return;
      tracked.current = trackConversion("purchase", {
        transaction_id: orderNumber,
        value: amountCents / 100,
        currency,
        items: items.map((item) => ({
          item_id: item.slug,
          item_name: item.name,
          price: item.priceCents / 100,
          quantity: item.qty,
        })),
      });
    };

    sendPurchase();
    window.addEventListener("eyc-analytics-ready", sendPurchase, {
      once: true,
    });
    return () =>
      window.removeEventListener("eyc-analytics-ready", sendPurchase);
  }, [amountCents, currency, items, orderNumber]);

  return null;
}
