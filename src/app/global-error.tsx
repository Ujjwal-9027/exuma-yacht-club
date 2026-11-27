"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("Root layout rendering failed:", error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          alignItems: "center",
          backgroundColor: "#fbf8f1",
          color: "#1e2427",
          display: "flex",
          fontFamily: "system-ui, sans-serif",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "2rem",
          textAlign: "center",
        }}
      >
        <main>
          <p>Exuma Yacht Club</p>
          <h1>We couldn&apos;t load the site.</h1>
          <p>Please try again shortly.</p>
          <button type="button" onClick={reset}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
