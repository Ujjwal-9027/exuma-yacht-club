"use client";

import { useCookieConsent } from "@/components/cookie-consent-provider";

export function CookiePreferencesButton() {
  const { openPreferences } = useCookieConsent();

  return (
    <button
      type="button"
      onClick={openPreferences}
      aria-haspopup="dialog"
      className="text-ivory-100/50 transition-colors hover:text-gold-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400"
    >
      Cookie Preferences
    </button>
  );
}
