"use client";

import { useCookieConsent } from "@/components/cookie-consent-provider";

export function GoogleMapEmbed({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className: string;
}) {
  const { consent, openPreferences } = useCookieConsent();

  if (!consent?.categories.functional) {
    return (
      <div
        role="group"
        aria-label="Google Map is blocked until functional cookies are enabled"
        className={`${className} flex flex-col items-center justify-center gap-3 bg-ivory-100 px-5 py-8 text-center`}
      >
        <p className="max-w-sm text-sm leading-relaxed text-ink-600">
          The map is provided by Google and is only loaded when you allow
          functional cookies.
        </p>
        <button
          type="button"
          onClick={openPreferences}
          aria-haspopup="dialog"
          className="inline-flex min-h-10 items-center justify-center border border-navy-900 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-900 transition-colors hover:bg-navy-900 hover:text-ivory-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
        >
          Manage Cookie Preferences
        </button>
      </div>
    );
  }

  return (
    <iframe
      title={title}
      src={src}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      className={className}
      allowFullScreen
    />
  );
}
