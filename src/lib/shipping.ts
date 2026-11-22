import { db } from "@/db";
import type { ShippingAddress, ShippingSettings } from "@/db/schema";

export type DeliverySpeed = "standard" | "priority";
export type ShippingQuoteMethod = {
  id: "usps_ground" | "usps_priority" | "miami_local" | "store_pickup" | "first_class_international";
  name: string;
  feeCents: number;
  estimatedDelivery: string;
  freeShipping?: boolean;
};

export type ShippingQuote = {
  fulfillment: "pickup" | "ship";
  methods: ShippingQuoteMethod[];
  taxCents: number;
  additionalFeeCents: number;
  subtotalCents: number;
  pickupAddress: string | null;
  pickupInstructions: string | null;
  localDeliveryEligibility: "eligible" | "outside_radius" | "unavailable" | "not_configured" | "provider_error" | "invalid_address";
  localDeliveryMessage: string;
};

export const MIAMI_LOCAL_DELIVERY_RADIUS_MILES = 3;

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  methods: [
    { id: "usps_ground", name: "USPS Ground", enabled: true, feeCents: 800, estimatedDelivery: "3–5 business days" },
    { id: "usps_priority", name: "USPS Priority", enabled: true, feeCents: 1200, estimatedDelivery: "3 business days" },
    { id: "miami_local", name: "Miami Beach Delivery", enabled: true, feeCents: 0, estimatedDelivery: "1–2 days" },
    { id: "store_pickup", name: "Store Pickup", enabled: true, feeCents: 0, estimatedDelivery: "Ready for collection" },
    { id: "first_class_international", name: "First Class International", enabled: true, feeCents: 2000, estimatedDelivery: "1–4 weeks" },
  ],
  usGroundFreeThresholdCents: 15000,
  domesticRegionCodes: ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC","AS","GU","MP","PR","VI"],
  restrictedCountries: [],
  localDeliveryEnabled: true,
  pickupEnabled: true,
  pickupAddress: "Queen's Highway, George Town, The Bahamas",
  pickupInstructions: "Collect from the Exuma Yacht Club marina gift shop.",
  pickupEstimatedTime: "",
  taxEnabled: false,
  taxCents: 0,
  additionalFeeCents: 0,
};

export function normalizeCountry(country: string): string {
  const value = country.trim().toLowerCase();
  if (["us", "usa", "united states", "united states of america"].includes(value)) return "US";
  if (["bs", "bahamas", "the bahamas"].includes(value)) return "BS";
  return country.trim().slice(0, 2).toUpperCase();
}

export function normalizeRegion(region: string): string {
  const value = region.trim().toUpperCase();
  const abbreviationMatch = value.match(/\(([A-Z]{2})\)\s*$/);
  if (abbreviationMatch) return abbreviationMatch[1];
  const stateNames: Record<string, string> = {
    "ALABAMA": "AL", "ALASKA": "AK", "ARIZONA": "AZ", "ARKANSAS": "AR",
    "CALIFORNIA": "CA", "COLORADO": "CO", "CONNECTICUT": "CT", "DELAWARE": "DE",
    "FLORIDA": "FL", "GEORGIA": "GA", "HAWAII": "HI", "IDAHO": "ID",
    "ILLINOIS": "IL", "INDIANA": "IN", "IOWA": "IA", "KANSAS": "KS",
    "KENTUCKY": "KY", "LOUISIANA": "LA", "MAINE": "ME", "MARYLAND": "MD",
    "MASSACHUSETTS": "MA", "MICHIGAN": "MI", "MINNESOTA": "MN",
    "MISSISSIPPI": "MS", "MISSOURI": "MO", "MONTANA": "MT", "NEBRASKA": "NE",
    "NEVADA": "NV", "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ",
    "NEW MEXICO": "NM", "NEW YORK": "NY", "NORTH CAROLINA": "NC",
    "NORTH DAKOTA": "ND", "OHIO": "OH", "OKLAHOMA": "OK", "OREGON": "OR",
    "PENNSYLVANIA": "PA", "RHODE ISLAND": "RI", "SOUTH CAROLINA": "SC",
    "SOUTH DAKOTA": "SD", "TENNESSEE": "TN", "TEXAS": "TX", "UTAH": "UT",
    "VERMONT": "VT", "VIRGINIA": "VA", "WASHINGTON": "WA",
    "WEST VIRGINIA": "WV", "WISCONSIN": "WI", "WYOMING": "WY",
    "DISTRICT OF COLUMBIA": "DC",
  };
  return stateNames[value] ?? (value.length === 2 ? value : "");
}

export function haversineMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(bLat - aLat);
  const dLng = radians(bLng - aLng);
  const lat1 = radians(aLat);
  const lat2 = radians(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const clampedH = Math.min(1, Math.max(0, h));
  return 3958.8 * 2 * Math.atan2(Math.sqrt(clampedH), Math.sqrt(1 - clampedH));
}

export function isWithinMiamiLocalDelivery(
  originLat: number,
  originLng: number,
  customerLat: number,
  customerLng: number,
  radiusMiles = MIAMI_LOCAL_DELIVERY_RADIUS_MILES,
): boolean {
  if (![originLat, originLng, customerLat, customerLng].every(Number.isFinite)) return false;
  if (originLat < -90 || originLat > 90 || customerLat < -90 || customerLat > 90) return false;
  if (originLng < -180 || originLng > 180 || customerLng < -180 || customerLng > 180) return false;
  return haversineMiles(originLat, originLng, customerLat, customerLng) <= radiusMiles;
}

export function isCompleteShippingAddress(address: ShippingAddress | null): boolean {
  if (!address) return false;
  if (!address.addressLine1.trim() || !address.city.trim() || !address.country.trim()) return false;
  const country = normalizeCountry(address.country);
  if (country === "US") {
    return Boolean(normalizeRegion(address.region ?? "") && address.postalCode?.trim().match(/^\d{5}(?:-\d{4})?$/));
  }
  return true;
}

type LocalDeliveryCheck = "eligible" | "outside_radius" | "not_configured" | "provider_error" | "invalid_address";

type GoogleAddressComponent = {
  long_name: string;
  short_name: string;
  types: string[];
};

type GeocodeResult =
  | {
      status: "verified";
      location: { lat: number; lng: number };
      formattedAddress: string;
      locationType: string;
      types: string[];
      partialMatch: boolean;
    }
  | { status: "invalid_address"; reason: string }
  | { status: "provider_error"; reason: string };

function logLocalDeliveryDebug(details: Record<string, unknown>) {
  if (process.env.NODE_ENV === "development") {
    console.info("[local-delivery-debug]", JSON.stringify(details));
  }
}

function classifyGeocodingDenial(errorMessage: string | undefined): string {
  const message = errorMessage?.toLowerCase() ?? "";
  if (message.includes("referer") || message.includes("referrer")) return "key_restriction";
  if (message.includes("billing")) return "billing_disabled";
  if (
    message.includes("api key") &&
    (message.includes("invalid") || message.includes("not valid"))
  ) {
    return "invalid_api_key";
  }
  if (
    message.includes("not authorized") ||
    message.includes("not enabled") ||
    message.includes("has not been used")
  ) {
    return "api_not_enabled_or_restricted";
  }
  return "request_denied";
}

function getAddressComponent(
  components: GoogleAddressComponent[],
  type: string,
  useShortName = false,
): string {
  const component = components.find((item) => item.types.includes(type));
  return component ? (useShortName ? component.short_name : component.long_name) : "";
}

function normalizeStreetName(value: string): string {
  const suffixes: Record<string, string> = {
    avenue: "ave",
    boulevard: "blvd",
    circle: "cir",
    court: "ct",
    drive: "dr",
    expressway: "expy",
    highway: "hwy",
    lane: "ln",
    parkway: "pkwy",
    place: "pl",
    road: "rd",
    street: "st",
    terrace: "ter",
    trail: "trl",
  };
  return value
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => suffixes[part] ?? part)
    .join(" ");
}

function matchesRequestedAddress(
  result: {
    address_components?: GoogleAddressComponent[];
    formatted_address?: string;
  },
  address: ShippingAddress,
): boolean {
  const components = result.address_components ?? [];
  const country = getAddressComponent(components, "country", true).toUpperCase();
  const state = getAddressComponent(components, "administrative_area_level_1", true);
  const postalCode = getAddressComponent(components, "postal_code").match(/^\d{5}/)?.[0] ?? "";
  const expectedPostalCode = address.postalCode?.match(/^\d{5}/)?.[0] ?? "";
  const expectedStreetNumber = address.addressLine1.match(/^\s*(\d+[a-z]?)\b/i)?.[1]?.toLowerCase();
  const actualStreetNumber = getAddressComponent(components, "street_number").toLowerCase();
  const expectedStreet = address.addressLine1
    .replace(/^\s*\d+[a-z]?\s*/i, "")
    .replace(/\s+(?:apt|apartment|unit|suite|ste|#)\b.*$/i, "")
    .trim();
  const actualStreet = [
    getAddressComponent(components, "route"),
    getAddressComponent(components, "street_direction"),
  ].filter(Boolean).join(" ");
  const normalizedRegion = normalizeRegion(address.region ?? "");
  const actualRegion = normalizeRegion(state);
  const resultCity = getAddressComponent(components, "locality").toLowerCase().trim();

  return country === "US" &&
    Boolean(expectedPostalCode) &&
    postalCode === expectedPostalCode &&
    actualRegion === normalizedRegion &&
    (!expectedStreetNumber || actualStreetNumber === expectedStreetNumber) &&
    Boolean(expectedStreet && actualStreet) &&
    normalizeStreetName(actualStreet) === normalizeStreetName(expectedStreet) &&
    (!resultCity || resultCity === address.city.toLowerCase().trim()) &&
    Boolean(result.formatted_address);
}

function getPrivateDeliveryConfiguration(): {
  latitude: number;
  longitude: number;
  radiusMiles: number;
  googleApiKey: string;
} | null {
  const latitude = Number(process.env.WAREHOUSE_LATITUDE);
  const longitude = Number(process.env.WAREHOUSE_LONGITUDE);
  const radiusMiles = Number(process.env.FREE_DELIVERY_RADIUS_MILES);
  const googleApiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (
    !process.env.WAREHOUSE_LATITUDE ||
    !process.env.WAREHOUSE_LONGITUDE ||
    !process.env.FREE_DELIVERY_RADIUS_MILES ||
    !googleApiKey ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    !Number.isFinite(radiusMiles) ||
    radiusMiles <= 0 ||
    radiusMiles > 100
  ) {
    return null;
  }
  return { latitude, longitude, radiusMiles, googleApiKey };
}

async function geocodeAddress(
  address: ShippingAddress,
  key: string,
): Promise<GeocodeResult> {
  const query = [address.addressLine1, address.addressLine2, address.city, address.region, address.postalCode, address.country].filter(Boolean).join(", ");
  try {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", query);
    url.searchParams.set("components", "country:US");
    url.searchParams.set("key", key);
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      console.error("Google Geocoding request failed:", "http_error");
      return { status: "provider_error", reason: "http_error" };
    }
    const data = await response.json() as {
      status?: string;
      error_message?: string;
      results?: Array<{
        partial_match?: boolean;
        types?: string[];
        formatted_address?: string;
        address_components?: GoogleAddressComponent[];
        geometry?: { location?: { lat: number; lng: number }; location_type?: string };
      }>;
    };
    if (data.status === "ZERO_RESULTS") return { status: "invalid_address", reason: "zero_results" };
    if (data.status !== "OK") {
      const reason =
        data.status === "REQUEST_DENIED"
          ? classifyGeocodingDenial(data.error_message)
          : data.status === "OVER_QUERY_LIMIT" || data.status === "OVER_DAILY_LIMIT"
            ? "quota_or_billing"
            : "provider_error";
      console.error("Google Geocoding request failed:", reason);
      return { status: "provider_error", reason };
    }
    const result = data.results?.find((item) =>
      !item.partial_match &&
      ["ROOFTOP", "RANGE_INTERPOLATED", "GEOMETRIC_CENTER"].includes(item.geometry?.location_type ?? "") &&
      ["street_address", "premise", "subpremise"].some((type) => item.types?.includes(type)) &&
      matchesRequestedAddress(item, address)
    ) ?? null;
    const location = result?.geometry?.location;
    return location &&
      Number.isFinite(location.lat) &&
      location.lat >= -90 &&
      location.lat <= 90 &&
      Number.isFinite(location.lng) &&
      location.lng >= -180 &&
      location.lng <= 180
      ? {
          status: "verified",
          location: { lat: location.lat, lng: location.lng },
          formattedAddress: result.formatted_address ?? "",
          locationType: result.geometry?.location_type ?? "",
          types: result.types ?? [],
          partialMatch: result.partial_match ?? false,
        }
      : { status: "invalid_address", reason: "no_precise_address_match" };
  } catch {
    console.error("Google Geocoding request failed:", "network_error");
    return { status: "provider_error", reason: "network_error" };
  }
}

export async function checkMiamiLocalDelivery(
  address: ShippingAddress,
): Promise<LocalDeliveryCheck> {
  if (!isCompleteShippingAddress(address)) {
    logLocalDeliveryDebug({
      submittedAddress: address,
      eligibility: "invalid_address",
      errorReason: "incomplete_address",
    });
    return "invalid_address";
  }
  if (normalizeCountry(address.country) !== "US") {
    logLocalDeliveryDebug({
      submittedAddress: address,
      eligibility: "outside_radius",
      errorReason: "unsupported_country",
    });
    return "outside_radius";
  }
  const configuration = getPrivateDeliveryConfiguration();
  if (!configuration) {
    logLocalDeliveryDebug({
      submittedAddress: address,
      eligibility: "not_configured",
      errorReason: "delivery_configuration_missing_or_invalid",
    });
    return "not_configured";
  }
  const geocoded = await geocodeAddress(address, configuration.googleApiKey);
  if (geocoded.status !== "verified") {
    logLocalDeliveryDebug({
      submittedAddress: address,
      geocodingResult: { status: geocoded.status },
      eligibility: geocoded.status,
      errorReason: geocoded.reason,
    });
    return geocoded.status;
  }
  const distanceMiles = haversineMiles(
    configuration.latitude,
    configuration.longitude,
    geocoded.location.lat,
    geocoded.location.lng,
  );
  const eligible = distanceMiles <= configuration.radiusMiles;
  logLocalDeliveryDebug({
    submittedAddress: address,
    geocodingResult: {
      formattedAddress: geocoded.formattedAddress,
      latitude: geocoded.location.lat,
      longitude: geocoded.location.lng,
      locationType: geocoded.locationType,
      types: geocoded.types,
      partialMatch: geocoded.partialMatch,
    },
    distanceMiles,
    eligibility: eligible ? "eligible" : "outside_radius",
    errorReason: null,
  });
  return eligible ? "eligible" : "outside_radius";
}

export async function calculateShippingQuote(
  fulfillment: "pickup" | "ship",
  address: ShippingAddress | null,
  subtotalCents: number,
  discountCents = 0,
): Promise<ShippingQuote> {
  const stored = process.env.MONGODB_URI ? await db.getSiteSettings() : null;
  const settings = { ...DEFAULT_SHIPPING_SETTINGS, ...(stored?.shipping ?? {}) };
  const method = (id: typeof settings.methods[number]["id"]) => settings.methods.find((item) => item.id === id);
  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);
  const methods: ShippingQuoteMethod[] = [];
  let localDeliveryEligibility: ShippingQuote["localDeliveryEligibility"] = "unavailable";
  let localDeliveryMessage = "Your address is outside the complimentary local delivery area. USPS shipping options are available.";

  if (fulfillment === "pickup") {
    const pickup = method("store_pickup");
    if (settings.pickupEnabled && pickup?.enabled) {
      methods.push({ id: "store_pickup", name: pickup.name, feeCents: 0, estimatedDelivery: settings.pickupEstimatedTime || pickup.estimatedDelivery });
    }
  } else if (address) {
    const country = normalizeCountry(address.country);
    if (settings.restrictedCountries.map((item) => item.trim().toUpperCase()).includes(country)) {
      return { fulfillment, methods: [], taxCents: 0, additionalFeeCents: 0, subtotalCents: discountedSubtotal, pickupAddress: null, pickupInstructions: null, localDeliveryEligibility: "unavailable", localDeliveryMessage };
    }
    if (country === "US") {
      const region = normalizeRegion(address.region ?? "");
      if (settings.domesticRegionCodes.includes(region)) {
        if (!settings.localDeliveryEnabled) {
          localDeliveryEligibility = "unavailable";
          localDeliveryMessage = "Complimentary local delivery is currently unavailable. USPS shipping options are available below.";
        } else {
          const localStatus = await checkMiamiLocalDelivery(address);
          localDeliveryEligibility = localStatus;
          if (localStatus === "not_configured") {
            localDeliveryEligibility = "not_configured";
            localDeliveryMessage = "Free local delivery is not configured. USPS shipping options are available below.";
          } else if (localStatus === "provider_error") {
            localDeliveryMessage = "Free local delivery could not be verified right now. USPS shipping options are available below.";
          } else if (localStatus === "invalid_address") {
            localDeliveryMessage = "We couldn't verify your delivery address. Please check the details and try again.";
          } else if (localStatus === "eligible") {
            const local = method("miami_local");
            if (local?.enabled) {
              methods.push({ id: "miami_local", name: local.name, feeCents: 0, estimatedDelivery: local.estimatedDelivery });
              localDeliveryMessage = "Great news! Your address qualifies for FREE local delivery.";
            } else {
              localDeliveryEligibility = "unavailable";
              localDeliveryMessage = "Complimentary local delivery is currently unavailable. Please choose a USPS shipping method.";
            }
          }
        }
        if (localDeliveryEligibility !== "eligible") {
          const ground = method("usps_ground");
          const priority = method("usps_priority");
          if (ground?.enabled) {
            const free = discountedSubtotal >= settings.usGroundFreeThresholdCents;
            methods.push({ id: "usps_ground", name: ground.name, feeCents: free ? 0 : ground.feeCents, estimatedDelivery: ground.estimatedDelivery, freeShipping: free });
          }
          if (priority?.enabled) methods.push({ id: "usps_priority", name: priority.name, feeCents: priority.feeCents, estimatedDelivery: priority.estimatedDelivery });
        }
      }
    } else {
      localDeliveryEligibility = "outside_radius";
      const international = method("first_class_international");
      if (international?.enabled) methods.push({ id: "first_class_international", name: international.name, feeCents: international.feeCents, estimatedDelivery: international.estimatedDelivery });
    }
  }

  return {
    fulfillment,
    methods,
    taxCents: settings.taxEnabled ? settings.taxCents : 0,
    additionalFeeCents: settings.additionalFeeCents,
    subtotalCents: discountedSubtotal,
    pickupAddress: settings.pickupEnabled ? settings.pickupAddress : null,
    pickupInstructions: settings.pickupEnabled ? settings.pickupInstructions : null,
    localDeliveryEligibility,
    localDeliveryMessage,
  };
}

export function getShippingFeeCents(
  fulfillment: "pickup" | "ship",
  address: ShippingAddress | null,
  deliverySpeed: DeliverySpeed,
  merchandiseSubtotalCents = 0,
): number {
  if (fulfillment === "pickup") return 0;
  if (!address) return deliverySpeed === "priority" ? 1200 : 800;
  if (normalizeCountry(address.country) !== "US") return 2000;
  if (deliverySpeed === "standard" && merchandiseSubtotalCents >= 15000) return 0;
  return deliverySpeed === "priority" ? 1200 : 800;
}