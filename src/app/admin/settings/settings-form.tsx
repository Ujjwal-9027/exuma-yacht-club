"use client";

import { useActionState } from "react";
import { Loader2, Save } from "lucide-react";
import { saveSiteSettingsAction, type ActionState } from "@/app/admin/actions";
import type { ShippingSettings } from "@/db/schema";

const initialState: ActionState = { error: null };

export function SettingsForm({
  values,
}: {
  values: {
    businessName: string;
    contactEmail: string;
    addressStreet?: string;
    addressLocality?: string;
    addressCountry?: string;
    addressPoBox?: string;
    marinaPhone?: string;
    whatsappLabel?: string;
    vhfChannel?: string;
    googleMapsUrl?: string;
    socialFacebook?: string;
    socialInstagram?: string;
    inquiryNotificationEmail?: string;
    orderNotificationEmail?: string;
    resnexusBookingUrl: string;
    dockwaUrl: string;
    whatsappNumber: string;
    seoTitle: string;
    seoDescription: string;
    shipping: ShippingSettings;
  };
}) {
  const shipping = values.shipping;
  const method = (id: ShippingSettings["methods"][number]["id"]) =>
    shipping.methods.find((item) => item.id === id);
  const [state, formAction, pending] = useActionState(
    saveSiteSettingsAction,
    initialState,
  );
  return (
    <form
      action={formAction}
      className="border border-sand-300 bg-white p-6 sm:p-8"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="businessName" className="field-label">
            Business name
          </label>
          <input
            id="businessName"
            name="businessName"
            required
            defaultValue={values.businessName}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="contactEmail" className="field-label">
            Contact email
          </label>
          <input
            id="contactEmail"
            name="contactEmail"
            type="email"
            defaultValue={values.contactEmail}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="marinaPhone" className="field-label">
            Marina & Dock Office phone
          </label>
          <input
            id="marinaPhone"
            name="marinaPhone"
            type="tel"
            defaultValue={values.marinaPhone ?? ""}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="whatsappLabel" className="field-label">
            WhatsApp display number
          </label>
          <input
            id="whatsappLabel"
            name="whatsappLabel"
            type="tel"
            defaultValue={values.whatsappLabel ?? ""}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="vhfChannel" className="field-label">
            VHF channel
          </label>
          <input
            id="vhfChannel"
            name="vhfChannel"
            defaultValue={values.vhfChannel ?? ""}
            className="field"
          />
        </div>
        <div className="sm:col-span-2 border-t border-sand-200 pt-5">
          <h2 className="font-display text-2xl text-navy-900">
            Social media links
          </h2>
          <p className="mt-1.5 text-xs text-ink-400">
            Configured profiles appear as icons in the public footer.
          </p>
        </div>
        <div>
          <label htmlFor="socialFacebook" className="field-label">
            Facebook URL
          </label>
          <input
            id="socialFacebook"
            name="socialFacebook"
            type="url"
            defaultValue={values.socialFacebook ?? ""}
            className="field"
            placeholder="https://www.facebook.com/..."
          />
        </div>
        <div>
          <label htmlFor="socialInstagram" className="field-label">
            Instagram URL
          </label>
          <input
            id="socialInstagram"
            name="socialInstagram"
            type="url"
            defaultValue={values.socialInstagram ?? ""}
            className="field"
            placeholder="https://www.instagram.com/..."
          />
        </div>
        <div>
          <label htmlFor="addressStreet" className="field-label">
            Street address
          </label>
          <input
            id="addressStreet"
            name="addressStreet"
            defaultValue={values.addressStreet ?? ""}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="addressLocality" className="field-label">
            Town / locality
          </label>
          <input
            id="addressLocality"
            name="addressLocality"
            defaultValue={values.addressLocality ?? ""}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="addressCountry" className="field-label">
            Country
          </label>
          <input
            id="addressCountry"
            name="addressCountry"
            defaultValue={values.addressCountry ?? ""}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="addressPoBox" className="field-label">
            Postal address / P.O. Box
          </label>
          <input
            id="addressPoBox"
            name="addressPoBox"
            defaultValue={values.addressPoBox ?? ""}
            className="field"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="googleMapsUrl" className="field-label">
            Google Maps directions URL
          </label>
          <input
            id="googleMapsUrl"
            name="googleMapsUrl"
            type="url"
            defaultValue={values.googleMapsUrl ?? ""}
            className="field"
            placeholder="https://maps.google.com/..."
          />
        </div>
        <div>
          <label htmlFor="inquiryNotificationEmail" className="field-label">
            Inquiry notification email
          </label>
          <input
            id="inquiryNotificationEmail"
            name="inquiryNotificationEmail"
            type="email"
            defaultValue={values.inquiryNotificationEmail ?? ""}
            className="field"
          />
          <p className="mt-1.5 text-xs text-ink-400">
            Contact, dining, dockage, stay, and fuel queries.
          </p>
        </div>
        <div>
          <label htmlFor="orderNotificationEmail" className="field-label">
            New order notification email
          </label>
          <input
            id="orderNotificationEmail"
            name="orderNotificationEmail"
            type="email"
            defaultValue={values.orderNotificationEmail ?? ""}
            className="field"
          />
          <p className="mt-1.5 text-xs text-ink-400">
            New shop orders and payment updates.
          </p>
        </div>
        <div>
          <label htmlFor="resnexusBookingUrl" className="field-label">
            ResNexus booking URL
          </label>
          <input
            id="resnexusBookingUrl"
            name="resnexusBookingUrl"
            type="url"
            defaultValue={values.resnexusBookingUrl}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="dockwaUrl" className="field-label">
            Dockwa booking URL
          </label>
          <input
            id="dockwaUrl"
            name="dockwaUrl"
            type="url"
            defaultValue={values.dockwaUrl}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="whatsappNumber" className="field-label">
            WhatsApp number
          </label>
          <input
            id="whatsappNumber"
            name="whatsappNumber"
            inputMode="tel"
            defaultValue={values.whatsappNumber}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="seoTitle" className="field-label">
            SEO title
          </label>
          <input
            id="seoTitle"
            name="seoTitle"
            required
            defaultValue={values.seoTitle}
            className="field"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="seoDescription" className="field-label">
            SEO description
          </label>
          <textarea
            id="seoDescription"
            name="seoDescription"
            rows={3}
            defaultValue={values.seoDescription}
            className="field resize-y"
          />
        </div>
        <div className="sm:col-span-2 border-t border-sand-200 pt-5">
          <h2 className="font-display text-2xl text-navy-900">Shipping, Delivery &amp; Fulfillment</h2>
          <p className="mt-1.5 text-xs text-ink-400">Rates and fulfillment settings are persisted and applied on the server.</p>
        </div>
        <div>
          <label htmlFor="shippingGroundFee" className="field-label">USPS Ground fee (USD)</label>
          <input id="shippingGroundFee" name="shippingGroundFee" type="number" min="0" step="0.01" defaultValue={(method("usps_ground")?.feeCents ?? 800) / 100} className="field" />
          <label className="mt-2 block text-xs"><input type="checkbox" name="shippingGroundEnabled" defaultChecked={method("usps_ground")?.enabled} /> Enable USPS Ground</label>
        </div>
        <div>
          <label htmlFor="shippingPriorityFee" className="field-label">USPS Priority fee (USD)</label>
          <input id="shippingPriorityFee" name="shippingPriorityFee" type="number" min="0" step="0.01" defaultValue={(method("usps_priority")?.feeCents ?? 1200) / 100} className="field" />
          <label className="mt-2 block text-xs"><input type="checkbox" name="shippingPriorityEnabled" defaultChecked={method("usps_priority")?.enabled} /> Enable USPS Priority</label>
        </div>
        <div>
          <label htmlFor="freeShippingThreshold" className="field-label">Free Ground threshold (USD)</label>
          <input id="freeShippingThreshold" name="freeShippingThreshold" type="number" min="0" step="0.01" defaultValue={shipping.usGroundFreeThresholdCents / 100} className="field" />
        </div>
        <div>
          <label htmlFor="shippingInternationalFee" className="field-label">International fee (USD)</label>
          <input id="shippingInternationalFee" name="shippingInternationalFee" type="number" min="0" step="0.01" defaultValue={(method("first_class_international")?.feeCents ?? 2000) / 100} className="field" />
          <label className="mt-2 block text-xs"><input type="checkbox" name="shippingInternationalEnabled" defaultChecked={method("first_class_international")?.enabled} /> Enable international shipping</label>
        </div>
        <div>
          <label className="field-label">Local delivery</label>
          <p className="text-sm text-ink-500">Complimentary delivery is available only within the configured local radius.</p>
          <label className="mt-2 block text-xs"><input type="checkbox" name="localDeliveryEnabled" defaultChecked={shipping.localDeliveryEnabled} /> Enable free local delivery</label>
        </div>
        <div>
          <label htmlFor="pickupAddress" className="field-label">Pickup address</label>
          <input id="pickupAddress" name="pickupAddress" defaultValue={shipping.pickupAddress} className="field" />
          <label className="mt-2 block text-xs"><input type="checkbox" name="pickupEnabled" defaultChecked={shipping.pickupEnabled} /> Enable store pickup</label>
        </div>
        <div>
          <label htmlFor="pickupInstructions" className="field-label">Pickup instructions</label>
          <textarea id="pickupInstructions" name="pickupInstructions" rows={3} defaultValue={shipping.pickupInstructions} className="field resize-y" />
        </div>
        <div>
          <label htmlFor="pickupEstimatedTime" className="field-label">Estimated pickup time</label>
          <input id="pickupEstimatedTime" name="pickupEstimatedTime" defaultValue={shipping.pickupEstimatedTime} className="field" />
        </div>
        <div>
          <label htmlFor="domesticRegionCodes" className="field-label">Domestic region codes</label>
          <textarea id="domesticRegionCodes" name="domesticRegionCodes" rows={3} defaultValue={shipping.domesticRegionCodes.join(", ")} className="field resize-y" />
        </div>
        <div>
          <label htmlFor="restrictedCountries" className="field-label">Restricted country codes</label>
          <textarea id="restrictedCountries" name="restrictedCountries" rows={3} defaultValue={shipping.restrictedCountries.join(", ")} className="field resize-y" />
        </div>
        <div>
          <label htmlFor="localDeliveryTime" className="field-label">Local delivery estimate</label>
          <input id="localDeliveryTime" name="localDeliveryTime" defaultValue={method("miami_local")?.estimatedDelivery} className="field" />
        </div>
        <div>
          <label htmlFor="shippingGroundTime" className="field-label">USPS Ground estimate</label>
          <input id="shippingGroundTime" name="shippingGroundTime" defaultValue={method("usps_ground")?.estimatedDelivery} className="field" />
        </div>
        <div>
          <label htmlFor="shippingPriorityTime" className="field-label">USPS Priority estimate</label>
          <input id="shippingPriorityTime" name="shippingPriorityTime" defaultValue={method("usps_priority")?.estimatedDelivery} className="field" />
        </div>
        <div>
          <label htmlFor="shippingInternationalTime" className="field-label">International estimate</label>
          <input id="shippingInternationalTime" name="shippingInternationalTime" defaultValue={method("first_class_international")?.estimatedDelivery} className="field" />
        </div>
        <div>
          <label htmlFor="taxFee" className="field-label">Tax amount (USD, future use)</label>
          <input id="taxFee" name="taxFee" type="number" min="0" step="0.01" defaultValue={shipping.taxCents / 100} className="field" />
          <label className="mt-2 block text-xs"><input type="checkbox" name="taxEnabled" defaultChecked={shipping.taxEnabled} /> Enable tax</label>
        </div>
        <div>
          <label htmlFor="additionalFee" className="field-label">Additional fee (USD)</label>
          <input id="additionalFee" name="additionalFee" type="number" min="0" step="0.01" defaultValue={shipping.additionalFeeCents / 100} className="field" />
        </div>
      </div>
      {state.error && (
        <p
          role="alert"
          className="mt-5 border border-[#e3c2bb] bg-[#fbf1ef] p-3 text-sm text-[#8f3526]"
        >
          {state.error}
        </p>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-sand-200 pt-6">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 border border-navy-900 bg-navy-900 px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ivory-50 hover:bg-transparent hover:text-navy-900 disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {pending ? "Saving" : "Save settings"}
        </button>
        <p className="text-xs text-ink-400">
          Secrets and payment credentials are intentionally excluded from this
          page.
        </p>
      </div>
    </form>
  );
}
