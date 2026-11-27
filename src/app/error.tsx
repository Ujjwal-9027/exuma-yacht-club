"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("Page rendering failed:", error);
    }
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory-50 px-6 py-24 text-center">
      <p className="overline-label">Something went wrong</p>
      <h1 className="mt-4 max-w-xl font-display text-4xl text-navy-900">
        We couldn&apos;t load this page.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-500">
        Please try again, or return to the Exuma Yacht Club home page.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded border border-gold-500 bg-gold-500 px-6 py-3 text-sm font-semibold text-navy-950"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded border border-sand-300 px-6 py-3 text-sm font-semibold text-navy-900"
        >
          Back to Home
        </Link>
      </div>
    </main>
  );
}
