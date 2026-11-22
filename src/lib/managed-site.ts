import { config, isPlaceholder } from "@/config/site";
import { db } from "@/db";
import { DEFAULT_ORDER_STATUS_EMAIL_TEMPLATES } from "@/lib/order-email-templates";
import { site } from "@/lib/site";
import type { ShippingSettings } from "@/db/schema";

const shippingDefaults: ShippingSettings = {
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

const defaults = {
  businessName: site.name,
  contactEmail: site.email.label,
  resnexusBookingUrl: config.resnexusBookingUrl,
  dockwaUrl: config.dockwaUrl,
  whatsappNumber: config.whatsappNumber,
  seoTitle: site.name,
  seoDescription: site.description,
  homeHeroTitle: "Exuma Yacht Club — More Than Just a Marina.",
  homeHeroLede: "Stay in the heart of George Town, with the waterfront at your door and Stocking Island beaches just a five-minute boat taxi away.",
  addressStreet: site.address.street,
  addressLocality: site.address.locality,
  addressCountry: site.address.country,
  addressPoBox: site.address.poBox,
  marinaPhone: site.phone.label,
  whatsappLabel: site.whatsapp.label,
  vhfChannel: site.vhf,
  googleMapsUrl: config.googleMapsUrl,
  socialFacebook: config.social.facebook,
  socialInstagram: config.social.instagram,
  inquiryNotificationEmail: "",
  orderNotificationEmail: "",
  orderStatusEmailTemplates: DEFAULT_ORDER_STATUS_EMAIL_TEMPLATES,
  shipping: shippingDefaults,
};

export async function getManagedSiteSettings() {
  if (!process.env.MONGODB_URI) return defaults;
  const stored = await db.getSiteSettings();
  if (!stored) return defaults;
  const legacyShipping = stored.shipping as (ShippingSettings & Record<string, unknown>) | undefined;
  if (
    legacyShipping &&
    ["localDeliveryOrigin", "localDeliveryOriginLat", "localDeliveryOriginLng", "localDeliveryRadiusMiles"]
      .some((key) => key in legacyShipping)
  ) {
    await db.clearLegacyDeliveryLocationSettings();
  }
  const {
    _id: _ignoredMongoId,
    updatedAt: _ignoredUpdatedAt,
    ...storedValues
  } = stored as typeof stored & { _id?: unknown };
  return {
    ...defaults,
    ...storedValues,
    shipping: {
      usGroundFreeThresholdCents: stored.shipping?.usGroundFreeThresholdCents ?? shippingDefaults.usGroundFreeThresholdCents,
      domesticRegionCodes: stored.shipping?.domesticRegionCodes ?? shippingDefaults.domesticRegionCodes,
      restrictedCountries: stored.shipping?.restrictedCountries ?? shippingDefaults.restrictedCountries,
      localDeliveryEnabled: stored.shipping?.localDeliveryEnabled ?? shippingDefaults.localDeliveryEnabled,
      pickupEnabled: stored.shipping?.pickupEnabled ?? shippingDefaults.pickupEnabled,
      pickupAddress: stored.shipping?.pickupAddress ?? shippingDefaults.pickupAddress,
      pickupInstructions: stored.shipping?.pickupInstructions ?? shippingDefaults.pickupInstructions,
      pickupEstimatedTime: stored.shipping?.pickupEstimatedTime ?? shippingDefaults.pickupEstimatedTime,
      taxEnabled: stored.shipping?.taxEnabled ?? shippingDefaults.taxEnabled,
      taxCents: stored.shipping?.taxCents ?? shippingDefaults.taxCents,
      additionalFeeCents: stored.shipping?.additionalFeeCents ?? shippingDefaults.additionalFeeCents,
      methods: shippingDefaults.methods.map((fallback) => {
        const storedMethod = stored.shipping?.methods?.find((item) => item.id === fallback.id);
        return storedMethod ? { ...fallback, ...storedMethod } : fallback;
      }),
    },
    businessName: site.name,
    contactEmail: site.email.label,
    addressStreet: site.address.street,
    addressLocality: site.address.locality,
    addressCountry: site.address.country,
    marinaPhone: site.phone.label,
    whatsappNumber: config.whatsappNumber,
    whatsappLabel: site.whatsapp.label,
    orderStatusEmailTemplates: {
      ...DEFAULT_ORDER_STATUS_EMAIL_TEMPLATES,
      ...(stored.orderStatusEmailTemplates ?? {}),
    },
    dockwaUrl: isPlaceholder(stored.dockwaUrl) ? config.dockwaUrl : stored.dockwaUrl,
  };
}

export type PublicContactSettings = {
  addressStreet: string;
  addressLocality: string;
  addressCountry: string;
  addressPoBox: string;
  marinaPhone: string;
  businessEmail: string;
  whatsappLabel: string;
  whatsappNumber: string;
  vhfChannel: string;
  googleMapsUrl: string;
  socialFacebook: string;
  socialInstagram: string;
};

export async function getPublicContactSettings(): Promise<PublicContactSettings> {
  const settings = await getManagedSiteSettings();
  const whatsappNumber = settings.whatsappNumber;
  return {
    addressStreet: settings.addressStreet,
    addressLocality: settings.addressLocality,
    addressCountry: settings.addressCountry,
    addressPoBox: settings.addressPoBox,
    marinaPhone: settings.marinaPhone,
    businessEmail: site.email.label,
    whatsappLabel: settings.whatsappLabel,
    whatsappNumber,
    vhfChannel: settings.vhfChannel,
    googleMapsUrl: settings.googleMapsUrl,
    socialFacebook: settings.socialFacebook,
    socialInstagram: settings.socialInstagram,
  };
}
