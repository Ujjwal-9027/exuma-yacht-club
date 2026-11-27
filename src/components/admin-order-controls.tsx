"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import Image from "next/image";
import {
  resendOrderConfirmationAction,
  updateOrderDetailsAction,
} from "@/app/admin/actions";

const buttonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 border border-sand-300 bg-white px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-900 transition-colors hover:border-gold-500 hover:bg-ivory-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500";

export function CopyButton({
  value,
  label = "Copy",
}: {
  value: string;
  label?: string;
}) {
  const [message, setMessage] = useState("");

  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied");
    } catch {
      setMessage("Copy failed");
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={copyValue}
        className={`${buttonClass} print:hidden`}
      >
        {label}
      </button>
      <span
        className="text-[10px] text-ink-500"
        aria-live="polite"
      >
        {message}
      </span>
    </span>
  );
}

export function PrintOrderButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`${buttonClass} print:hidden`}
    >
      Print invoice
    </button>
  );
}

export function OrderItemThumbnail({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  const [unavailable, setUnavailable] = useState(!src);

  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-sand-200 bg-ivory-100">
      {src && !unavailable ? (
        <Image
          src={src}
          alt={alt}
          width={64}
          height={64}
          unoptimized
          className="h-full w-full object-cover"
          onError={() => setUnavailable(true)}
        />
      ) : (
        <span className="text-center text-[9px] uppercase tracking-[0.08em] text-ink-400">
          Image unavailable
        </span>
      )}
    </div>
  );
}

function PendingSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full border border-navy-900 bg-navy-900 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory-50 transition-colors hover:bg-transparent hover:text-navy-900 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Saving…" : "Save changes"}
    </button>
  );
}

function PendingConfirmationButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full border border-navy-900 bg-white px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-900 transition-colors hover:bg-navy-900 hover:text-ivory-50 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Sending…" : "Resend confirmation"}
    </button>
  );
}

export function FulfillmentForm({
  orderId,
  currentStatus,
  shippingCarrier,
  trackingNumber,
  trackingUrl,
  cancellationReason,
  isCarrierShipping,
}: {
  orderId: number;
  currentStatus: string;
  shippingCarrier: string;
  trackingNumber: string;
  trackingUrl: string;
  cancellationReason: string;
  isCarrierShipping: boolean;
}) {
  const [dirty, setDirty] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(currentStatus);

  useEffect(() => {
    if (!dirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const confirmInternalNavigation = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target ||
        link.origin !== window.location.origin ||
        link.pathname === window.location.pathname
      ) {
        return;
      }
      if (!window.confirm("You have unsaved fulfilment changes. Leave this page?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    document.addEventListener("click", confirmInternalNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      document.removeEventListener("click", confirmInternalNavigation, true);
    };
  }, [dirty]);

  return (
    <form
      action={updateOrderDetailsAction.bind(null, orderId)}
      className="mt-5 space-y-4"
      onChange={() => setDirty(true)}
      onSubmit={(event) => {
        if (
          selectedStatus === "cancelled" &&
          currentStatus !== "cancelled" &&
          !window.confirm(
            "Cancel this order? This will not issue a refund.",
          )
        ) {
          event.preventDefault();
          return;
        }
        setDirty(false);
      }}
    >
      <div>
        <label htmlFor="status" className="field-label">
          Fulfilment status
        </label>
        <select
          id="status"
          name="status"
          value={selectedStatus}
          onChange={(event) => {
            setSelectedStatus(event.target.value);
            setDirty(true);
          }}
          className="field"
        >
          {[
            "pending",
            "processing",
            "ready",
            "shipped",
            "delivered",
            "fulfilled",
            "cancelled",
          ].map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>
      {isCarrierShipping && (
        <>
          <div>
            <label htmlFor="shippingCarrier" className="field-label">
              Carrier
            </label>
            <select
              id="shippingCarrier"
              name="shippingCarrier"
              defaultValue={shippingCarrier}
              className="field"
            >
              <option value="">Select a carrier</option>
              {shippingCarrier &&
                !["USPS", "UPS", "FedEx", "DHL", "Other"].includes(
                  shippingCarrier,
                ) && (
                  <option value={shippingCarrier}>{shippingCarrier}</option>
                )}
              {["USPS", "UPS", "FedEx", "DHL", "Other"].map((carrier) => (
                <option key={carrier} value={carrier}>
                  {carrier}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trackingNumber" className="field-label">
              Tracking number
            </label>
            <input
              id="trackingNumber"
              name="trackingNumber"
              defaultValue={trackingNumber}
              maxLength={160}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="trackingUrl" className="field-label">
              Tracking URL (optional)
            </label>
            <input
              id="trackingUrl"
              name="trackingUrl"
              type="url"
              defaultValue={trackingUrl}
              maxLength={2048}
              placeholder="https://"
              className="field"
            />
          </div>
        </>
      )}
      {selectedStatus === "cancelled" && (
        <div>
          <label htmlFor="cancellationReason" className="field-label">
            Cancellation reason
          </label>
          <textarea
            id="cancellationReason"
            name="cancellationReason"
            defaultValue={cancellationReason}
            rows={3}
            maxLength={1000}
            required
            placeholder="Required when cancelling an order"
            className="field resize-y"
          />
        </div>
      )}
      {dirty && (
        <p className="text-xs text-gold-700" role="status">
          Unsaved changes
        </p>
      )}
      <PendingSubmitButton />
    </form>
  );
}

export function ResendConfirmationForm({ orderId }: { orderId: number }) {
  return (
    <form
      action={resendOrderConfirmationAction.bind(null, orderId)}
      className="print:hidden"
    >
      <PendingConfirmationButton />
    </form>
  );
}
