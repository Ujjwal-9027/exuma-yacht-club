"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CookieConsentRecord,
  CookieConsentSelection,
} from "@/lib/cookie-consent";

export function CookiePreferencesDialog({
  initialConsent,
  analyticsAvailable,
  saving,
  error,
  onSave,
  onClose,
}: {
  initialConsent: CookieConsentRecord | null;
  analyticsAvailable: boolean;
  saving: boolean;
  error: string | null;
  onSave: (selection: CookieConsentSelection) => void;
  onClose: () => void;
}) {
  const [functional, setFunctional] = useState(
    initialConsent?.categories.functional ?? false,
  );
  const [analytics, setAnalytics] = useState(
    analyticsAvailable ? initialConsent?.categories.analytics ?? false : false,
  );
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href]',
        ),
      );
    focusable()[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  const acceptAll = () =>
    onSave({ functional: true, analytics: analyticsAvailable });
  const rejectOptional = () =>
    onSave({ functional: false, analytics: false });

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto bg-navy-950/65 p-0 sm:items-center sm:p-5">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-preferences-title"
        aria-describedby="cookie-preferences-description"
        tabIndex={-1}
        className="my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto border border-sand-300 bg-ivory-50 p-5 shadow-2xl focus:outline-none sm:p-8"
      >
        <div className="flex items-start justify-between gap-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-700">
              Privacy preferences
            </p>
            <h2
              id="cookie-preferences-title"
              className="mt-2 font-display text-2xl text-navy-950 sm:text-3xl"
            >
              Choose what you allow
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close cookie preferences"
            className="inline-flex min-h-10 shrink-0 items-center justify-center border border-sand-400 px-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-navy-900 hover:bg-sand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        <p
          id="cookie-preferences-description"
          className="mt-4 text-sm leading-relaxed text-ink-700"
        >
          Essential storage is always on. Optional categories start disabled
          unless you previously saved a choice. You can change your selection
          at any time using Cookie Preferences in the footer.
        </p>

        <div className="mt-6 space-y-3">
          <section className="border border-sand-300 bg-white p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold text-navy-950">
                  Essential Cookies
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  Required for security, order access, and checkout. Your
                  shopping cart uses essential first-party browser storage.
                  These are always enabled.
                </p>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                aria-label="Essential cookies are always enabled"
                className="mt-1 h-5 w-5 shrink-0 accent-navy-900"
              />
            </div>
          </section>

          <section className="border border-sand-300 bg-white p-4 sm:p-5">
            <label className="flex cursor-pointer items-start justify-between gap-4">
              <span>
                <span className="block font-semibold text-navy-950">
                  Functional Cookies
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-ink-600">
                  Load embedded Google Maps. Google may receive connection
                  information and use its own storage when a map is loaded.
                </span>
              </span>
              <input
                type="checkbox"
                checked={functional}
                onChange={(event) => setFunctional(event.target.checked)}
                aria-label="Allow functional cookies and embedded maps"
                className="mt-1 h-5 w-5 shrink-0 accent-navy-900"
              />
            </label>
          </section>

          {analyticsAvailable && (
            <section className="border border-sand-300 bg-white p-4 sm:p-5">
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <span>
                  <span className="block font-semibold text-navy-950">
                    Analytics Cookies
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-ink-600">
                    Allow Google Analytics 4 to measure website usage. It will
                    only load when the site owner has configured it and you
                    enable this category.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(event) => setAnalytics(event.target.checked)}
                  aria-label="Allow Google Analytics"
                  className="mt-1 h-5 w-5 shrink-0 accent-navy-900"
                />
              </label>
            </section>
          )}
        </div>

        {!analyticsAvailable && (
          <p className="mt-4 text-xs leading-relaxed text-ink-500">
            Google Analytics is not currently enabled for this deployment.
          </p>
        )}
        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Marketing cookies and advertising pixels are not currently used by
          this site, so there is no marketing category to enable.
        </p>

        {error && (
          <p className="mt-4 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 grid gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={acceptAll}
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center border border-navy-900 bg-navy-900 px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-ivory-50 hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-wait disabled:opacity-60"
          >
            Accept All
          </button>
          <button
            type="button"
            onClick={rejectOptional}
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center border border-navy-900 bg-navy-900 px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-ivory-50 hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-wait disabled:opacity-60"
          >
            Reject Optional Cookies
          </button>
          <button
            type="button"
            onClick={() => onSave({ functional, analytics })}
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center border border-navy-900 bg-transparent px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-navy-950 hover:bg-sand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save Preferences"}
          </button>
        </div>
      </div>
    </div>
  );
}
