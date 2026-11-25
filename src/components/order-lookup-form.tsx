"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Search } from "lucide-react";

export function OrderLookupForm() {
  const [lookup, setLookup] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"request" | "verify">("request");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: step, lookup, ...(step === "verify" ? { code } : {}) }),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || "Order lookup could not be completed.");
      if (step === "request") {
        setStep("verify");
        setMessage(result.message || "If an order matches, a verification code has been sent to the checkout email.");
      } else {
        window.location.replace("/order-lookup/results");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Order lookup could not be completed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <div>
        <label htmlFor="order-lookup" className="field-label">Email address or order number</label>
        <input
          id="order-lookup"
          type="text"
          autoComplete="email"
          required
          maxLength={160}
          value={lookup}
          onChange={(event) => setLookup(event.target.value)}
          placeholder="you@example.com or EYC-..."
          className="field"
          readOnly={step === "verify"}
        />
      </div>
      {step === "verify" && (
        <div>
          <label htmlFor="order-lookup-code" className="field-label">6-digit verification code</label>
          <input
            id="order-lookup-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            required
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="field"
          />
        </div>
      )}
      {message && <p role="status" className="text-sm leading-relaxed text-ink-600">{message}</p>}
      {error && <p role="alert" className="text-sm text-[#8f3526]">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 border border-navy-900 bg-navy-900 px-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ivory-50 transition-colors hover:bg-transparent hover:text-navy-900 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
        {pending ? "Please wait…" : step === "request" ? "Find my order" : "Verify and view orders"}
      </button>
      {step === "verify" && (
        <button
          type="button"
          onClick={() => { setStep("request"); setCode(""); setMessage(""); setError(""); }}
          className="w-full text-center text-xs font-semibold uppercase tracking-[0.12em] text-ink-500 underline underline-offset-4 hover:text-navy-900"
        >
          Use a different email or order number
        </button>
      )}
    </form>
  );
}
