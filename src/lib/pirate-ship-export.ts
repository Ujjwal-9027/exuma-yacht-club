import type { Order, ShippingAddress } from "@/db/schema";
import { normalizeRegion } from "@/lib/shipping";

export const PIRATE_SHIP_HEADERS = [
  "Name",
  "Address Line 1",
  "Address Line 2",
  "City",
  "State",
  "ZIP",
  "Country",
] as const;

const COUNTRY_ALIASES: Record<string, string> = {
  US: "US",
  USA: "US",
  "UNITED STATES": "US",
  "UNITED STATES OF AMERICA": "US",
  BS: "BS",
  BAHAMAS: "BS",
  "THE BAHAMAS": "BS",
  "COMMONWEALTH OF THE BAHAMAS": "BS",
  CA: "CA",
  CANADA: "CA",
  GB: "GB",
  UK: "GB",
  "UNITED KINGDOM": "GB",
  "UNITED KINGDOM OF GREAT BRITAIN AND NORTHERN IRELAND": "GB",
  AU: "AU",
  AUSTRALIA: "AU",
  AE: "AE",
  "UNITED ARAB EMIRATES": "AE",
  DE: "DE",
  GERMANY: "DE",
  FR: "FR",
  FRANCE: "FR",
  IE: "IE",
  IRELAND: "IE",
  IT: "IT",
  ITALY: "IT",
  JP: "JP",
  JAPAN: "JP",
  JM: "JM",
  JAMAICA: "JM",
  MX: "MX",
  MEXICO: "MX",
  NL: "NL",
  NETHERLANDS: "NL",
  NZ: "NZ",
  "NEW ZEALAND": "NZ",
  PT: "PT",
  PORTUGAL: "PT",
  SG: "SG",
  SINGAPORE: "SG",
  ES: "ES",
  SPAIN: "ES",
  CH: "CH",
  SWITZERLAND: "CH",
  ZA: "ZA",
  "SOUTH AFRICA": "ZA",
  KR: "KR",
  "SOUTH KOREA": "KR",
  DO: "DO",
  "DOMINICAN REPUBLIC": "DO",
  BR: "BR",
  BRAZIL: "BR",
  IN: "IN",
  INDIA: "IN",
  NO: "NO",
  NORWAY: "NO",
  SE: "SE",
  SWEDEN: "SE",
  DK: "DK",
  DENMARK: "DK",
  BE: "BE",
  BELGIUM: "BE",
  AT: "AT",
  AUSTRIA: "AT",
  PL: "PL",
  POLAND: "PL",
  GR: "GR",
  GREECE: "GR",
  FI: "FI",
  FINLAND: "FI",
  IL: "IL",
  ISRAEL: "IL",
  TR: "TR",
  TURKEY: "TR",
  TH: "TH",
  THAILAND: "TH",
  PH: "PH",
  PHILIPPINES: "PH",
  ID: "ID",
  INDONESIA: "ID",
  CN: "CN",
  CHINA: "CN",
  HK: "HK",
  "HONG KONG": "HK",
  MY: "MY",
  MALAYSIA: "MY",
  AR: "AR",
  ARGENTINA: "AR",
  CL: "CL",
  CHILE: "CL",
  CO: "CO",
  COLOMBIA: "CO",
};

const TERMINAL_STATUSES = new Set([
  "cancelled",
  "refunded",
  "failed",
  "shipped",
  "delivered",
  "fulfilled",
]);

export type PirateShipOrder = Pick<
  Order,
  | "id"
  | "orderNumber"
  | "paymentStatus"
  | "fulfillment"
  | "shippingMethodId"
  | "status"
  | "fulfillmentStatus"
  | "trackingNumber"
  | "shippingAddress"
  | "pirateShipLastExportedAt"
  | "pirateShipExportCount"
>;

export function getPirateShipEligibilityIssue(order: PirateShipOrder): string | null {
  if (order.paymentStatus !== "paid") return "Order is not paid.";
  if (order.fulfillment !== "ship") return "Order is not shipping.";
  if (order.shippingMethodId === "miami_local") return "Local delivery is excluded.";
  if (order.shippingMethodId === "store_pickup") return "Local pickup is excluded.";
  if (!["usps_ground", "usps_priority", "first_class_international"].includes(order.shippingMethodId ?? "")) {
    return "A supported shipping method is not recorded.";
  }
  if (
    TERMINAL_STATUSES.has(order.status.toLowerCase()) ||
    TERMINAL_STATUSES.has((order.fulfillmentStatus ?? "").toLowerCase())
  ) {
    return "Order is cancelled, failed, refunded, or already shipped.";
  }
  if (order.trackingNumber?.trim()) return "Tracking information is already recorded.";
  return null;
}

export function getPirateShipAddressIssues(
  address: ShippingAddress | null | undefined,
): string[] {
  if (!address) return ["Shipping address"];
  const issues: string[] = [];
  if (typeof address.recipientName !== "string" || !address.recipientName.trim()) {
    issues.push("Recipient name");
  }
  if (typeof address.addressLine1 !== "string" || !address.addressLine1.trim()) {
    issues.push("Address Line 1");
  }
  if (typeof address.city !== "string" || !address.city.trim()) issues.push("City");
  const country = normalizePirateShipCountry(
    typeof address.country === "string" ? address.country : "",
  );
  if (!country) issues.push("Country");
  if (country === "US") {
    if (
      typeof address.region !== "string" ||
      !address.region.trim() ||
      !normalizeRegion(address.region)
    ) issues.push("State");
    if (
      typeof address.postalCode !== "string" ||
      !address.postalCode.trim() ||
      !/^\d{5}(?:-\d{4})?$/.test(address.postalCode.trim())
    ) {
      issues.push("ZIP");
    }
  }
  return issues;
}

export function normalizePirateShipCountry(value: string): string | null {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, " ");
  const alias = COUNTRY_ALIASES[normalized];
  if (alias) return alias;
  if (!/^[A-Z]{2}$/.test(normalized)) return null;
  const displayName = new Intl.DisplayNames(["en"], { type: "region" }).of(normalized);
  return displayName && displayName !== normalized && displayName !== "Unknown Region"
    ? normalized
    : null;
}

function csvCell(value: string): string {
  const safeValue = /^[\u0000-\u0020\uFEFF]*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safeValue)
    ? `"${safeValue.replace(/"/g, '""')}"`
    : safeValue;
}

export function createPirateShipCsv(orders: PirateShipOrder[]): string {
  const rows = orders.map((order) => {
    const address = order.shippingAddress!;
    const country = normalizePirateShipCountry(address.country)!;
    const state = country === "US" ? normalizeRegion(address.region ?? "") : address.region?.trim() ?? "";
    return [
      address.recipientName!.trim(),
      address.addressLine1.trim(),
      address.addressLine2?.trim() ?? "",
      address.city.trim(),
      state,
      address.postalCode?.trim() ?? "",
      country,
    ].map(csvCell).join(",");
  });
  return [PIRATE_SHIP_HEADERS.join(","), ...rows].join("\r\n") + "\r\n";
}
