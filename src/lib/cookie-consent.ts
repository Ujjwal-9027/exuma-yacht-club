export const COOKIE_CONSENT_COOKIE_NAME = "eyc_cookie_consent";
export const COOKIE_CONSENT_POLICY_VERSION = "2026-11-27";
export const DEFAULT_COOKIE_CONSENT_MAX_AGE_DAYS = 183;

export type CookieConsentCategories = {
  essential: true;
  functional: boolean;
  analytics: boolean;
  marketing: false;
};

export type CookieConsentRecord = {
  policyVersion: string;
  decidedAt: string;
  categories: CookieConsentCategories;
};

export type CookieConsentSelection = {
  functional: boolean;
  analytics: boolean;
};

export function isCookieConsentRecord(
  value: unknown,
): value is CookieConsentRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<CookieConsentRecord>;
  const categories = record.categories;
  return (
    record.policyVersion === COOKIE_CONSENT_POLICY_VERSION &&
    typeof record.decidedAt === "string" &&
    Boolean(Number.isFinite(Date.parse(record.decidedAt))) &&
    Boolean(categories) &&
    categories?.essential === true &&
    typeof categories.functional === "boolean" &&
    typeof categories.analytics === "boolean" &&
    categories.marketing === false
  );
}

export function parseCookieConsent(
  value: string | undefined,
  now = Date.now(),
  maxAgeSeconds = DEFAULT_COOKIE_CONSENT_MAX_AGE_DAYS * 24 * 60 * 60,
): CookieConsentRecord | null {
  if (!value) return null;

  try {
    const record: unknown = JSON.parse(decodeURIComponent(value));
    if (!isCookieConsentRecord(record)) return null;

    const decidedAt = Date.parse(record.decidedAt);
    if (decidedAt > now || now - decidedAt >= maxAgeSeconds * 1000) {
      return null;
    }

    return record;
  } catch {
    return null;
  }
}

export function serializeCookieConsent(record: CookieConsentRecord): string {
  return encodeURIComponent(JSON.stringify(record));
}

export function createCookieConsent(
  selection: CookieConsentSelection,
  decidedAt = new Date(),
): CookieConsentRecord {
  return {
    policyVersion: COOKIE_CONSENT_POLICY_VERSION,
    decidedAt: decidedAt.toISOString(),
    categories: {
      essential: true,
      functional: selection.functional,
      analytics: selection.analytics,
      marketing: false,
    },
  };
}
