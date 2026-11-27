"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  isCookieConsentRecord,
  type CookieConsentRecord,
  type CookieConsentSelection,
} from "@/lib/cookie-consent";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { CookiePreferencesDialog } from "@/components/cookie-preferences-dialog";
import {
  disableGoogleAnalytics,
  GoogleAnalytics,
} from "@/components/google-analytics";

type CookieConsentContextValue = {
  consent: CookieConsentRecord | null;
  openPreferences: () => void;
};

const CookieConsentContext =
  createContext<CookieConsentContextValue | null>(null);

export function useCookieConsent() {
  const context = useContext(CookieConsentContext);
  if (!context) {
    throw new Error("useCookieConsent must be used inside CookieConsentProvider");
  }
  return context;
}

export function CookieConsentProvider({
  children,
  initialConsent,
  analyticsAvailable,
  analyticsMeasurementId,
}: {
  children: ReactNode;
  initialConsent: CookieConsentRecord | null;
  analyticsAvailable: boolean;
  analyticsMeasurementId: string;
}) {
  const pathname = usePathname();
  const [consent, setConsent] = useState(initialConsent);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyticsSuppressed, setAnalyticsSuppressed] = useState(false);
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  const openPreferences = useCallback(() => {
    setError(null);
    setPreferencesOpen(true);
  }, []);

  const closePreferences = useCallback(() => {
    setPreferencesOpen(false);
  }, []);

  const savePreferences = useCallback(
    async (selection: CookieConsentSelection) => {
      setSaving(true);
      setError(null);

      if (!selection.analytics) {
        setAnalyticsSuppressed(true);
        disableGoogleAnalytics();
      }

      try {
        const response = await fetch("/api/privacy/consent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            functional: selection.functional,
            analytics: analyticsAvailable && selection.analytics,
          }),
        });
        if (!response.ok) {
          throw new Error("Consent preference request failed.");
        }

        const payload: unknown = await response.json();
        const record =
          payload && typeof payload === "object" && "consent" in payload
            ? payload.consent
            : null;
        if (!isCookieConsentRecord(record)) {
          throw new Error("Consent preference response was invalid.");
        }

        setConsent(record);
        setAnalyticsSuppressed(false);
        setPreferencesOpen(false);
      } catch {
        setError(
          "We couldn’t save your preferences. Please try again; your choices have not been saved.",
        );
      } finally {
        setSaving(false);
      }
    },
    [analyticsAvailable],
  );

  const contextValue = useMemo(
    () => ({ consent, openPreferences }),
    [consent, openPreferences],
  );
  const analyticsAllowed =
    !isAdminRoute &&
    analyticsAvailable &&
    !analyticsSuppressed &&
    consent?.categories.analytics === true;

  return (
    <CookieConsentContext.Provider value={contextValue}>
      {children}
      {!isAdminRoute && !consent && (
        <CookieConsentBanner
          onAcceptAll={() =>
            void savePreferences({
              functional: true,
              analytics: analyticsAvailable,
            })
          }
          onRejectOptional={() =>
            void savePreferences({ functional: false, analytics: false })
          }
          onCustomize={openPreferences}
          saving={saving}
          error={preferencesOpen ? null : error}
        />
      )}
      {!isAdminRoute && preferencesOpen && (
        <CookiePreferencesDialog
          key={consent?.decidedAt ?? "no-consent"}
          initialConsent={consent}
          analyticsAvailable={analyticsAvailable}
          saving={saving}
          error={error}
          onSave={(selection) => void savePreferences(selection)}
          onClose={closePreferences}
        />
      )}
      {analyticsAllowed && (
        <GoogleAnalytics
          measurementId={analyticsMeasurementId}
          functionalConsent={consent.categories.functional}
        />
      )}
    </CookieConsentContext.Provider>
  );
}
