import Link from "next/link";

export function CookieConsentBanner({
  onAcceptAll,
  onRejectOptional,
  onCustomize,
  saving,
  error,
}: {
  onAcceptAll: () => void;
  onRejectOptional: () => void;
  onCustomize: () => void;
  saving: boolean;
  error: string | null;
}) {
  const primaryButtonClass =
    "inline-flex min-h-11 w-full items-center justify-center border border-navy-900 bg-navy-900 px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory-50 transition-colors hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-wait disabled:opacity-60";

  return (
    <aside
      aria-labelledby="cookie-banner-title"
      className="fixed inset-x-0 bottom-0 z-[70] border-t border-sand-300 bg-ivory-50 shadow-[0_-12px_40px_rgba(11,28,47,0.18)]"
    >
      <div className="mx-auto max-h-[85dvh] max-w-7xl overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 sm:px-8 sm:py-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(28rem,0.9fr)] lg:items-center lg:gap-10">
          <div>
            <h2
              id="cookie-banner-title"
              className="font-display text-xl text-navy-950 sm:text-2xl"
            >
              Your Privacy Matters
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-700">
              We use essential cookies to ensure our website functions
              properly. With your permission, we may also use optional cookies
              to improve your browsing experience, analyze website traffic, and
              personalize content. You can accept all cookies, reject optional
              cookies, or customize your preferences. For more information,
              please read our{" "}
              <Link
                href="/privacy"
                className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-gold-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              >
                Privacy Policy
              </Link>
              .
            </p>
            {error && (
              <p className="mt-3 text-sm text-red-800" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              className={primaryButtonClass}
              onClick={onAcceptAll}
              disabled={saving}
            >
              Accept All
            </button>
            <button
              type="button"
              className={primaryButtonClass}
              onClick={onRejectOptional}
              disabled={saving}
            >
              Reject Optional Cookies
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center border border-navy-900 bg-transparent px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-950 transition-colors hover:bg-sand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-wait disabled:opacity-60"
              onClick={onCustomize}
              disabled={saving}
            >
              Customize Preferences
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
