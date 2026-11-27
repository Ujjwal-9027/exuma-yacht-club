import { DEFAULT_COOKIE_CONSENT_MAX_AGE_DAYS } from "@/lib/cookie-consent";

export function getCookieConsentMaxAgeSeconds(): number {
  const configuredDays = process.env.COOKIE_CONSENT_MAX_AGE_DAYS?.trim();
  if (!configuredDays) {
    return DEFAULT_COOKIE_CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
  }

  if (!/^\d+$/.test(configuredDays)) {
    throw new Error("COOKIE_CONSENT_MAX_AGE_DAYS must be a whole number.");
  }

  const days = Number(configuredDays);
  if (!Number.isSafeInteger(days) || days < 1 || days > 730) {
    throw new Error("COOKIE_CONSENT_MAX_AGE_DAYS must be between 1 and 730.");
  }

  return days * 24 * 60 * 60;
}
