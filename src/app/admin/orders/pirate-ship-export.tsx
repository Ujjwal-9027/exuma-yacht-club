"use client";

import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type ExportOrder = {
  id: number;
  orderNumber: string;
  eligible: boolean;
  issue: string | null;
  missingAddressFields: string[];
  lastExportedAt: string | null;
};

type ExportRequest = {
  mode: "selected" | "all";
  orderIds?: number[];
  allowReexport?: boolean;
};

type ExportIssue = {
  orderId: number;
  orderNumber: string;
  issue?: string;
  missingFields?: string[];
};

type PreviousExport = {
  orderId: number;
  orderNumber: string;
  lastExportedAt: string | null;
};

const SelectionContext = createContext<{
  selectedIds: number[];
  setSelectedIds: Dispatch<SetStateAction<number[]>>;
} | null>(null);

export function PirateShipOrderCheckbox({
  orderId,
  orderNumber,
  disabled,
}: {
  orderId: number;
  orderNumber: string;
  disabled: boolean;
}) {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error("Pirate Ship order checkbox must be inside its selection provider.");
  const checked = selection.selectedIds.includes(orderId);
  return (
    <input
      type="checkbox"
      aria-label={`Select order ${orderNumber} for Pirate Ship export`}
      checked={checked}
      disabled={disabled}
      onChange={(event) => {
        selection.setSelectedIds((current) =>
          event.target.checked
            ? [...current, orderId]
            : current.filter((id) => id !== orderId),
        );
      }}
      className="h-4 w-4 accent-navy-900 disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

export function PirateShipExportPanel({
  orders,
  children,
}: {
  orders: ExportOrder[];
  children: ReactNode;
}) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ExportIssue[]>([]);
  const [previouslyExported, setPreviouslyExported] = useState<PreviousExport[]>([]);
  const [confirmationRequest, setConfirmationRequest] = useState<ExportRequest | null>(null);
  const router = useRouter();

  async function exportOrders(exportRequest: ExportRequest) {
    setPending(true);
    setError("");
    setMessage("");
    setIssues([]);
    try {
      const response = await fetch("/api/admin/orders/pirate-ship-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(exportRequest),
      });
      if (!response.ok) {
        const body = await response.json() as {
          error?: string;
          orders?: ExportIssue[];
          previouslyExported?: PreviousExport[];
        };
        if (response.status === 409 && body.previouslyExported) {
          setPreviouslyExported(body.previouslyExported);
          setConfirmationRequest(exportRequest);
        } else {
          setError(body.error ?? "The CSV export could not be completed.");
          setIssues(body.orders ?? []);
        }
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ??
        `pirate-ship-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setSelectedIds([]);
      setPreviouslyExported([]);
      setConfirmationRequest(null);
      setMessage("CSV downloaded. Export history was recorded; no order fulfillment or email was triggered.");
      router.refresh();
    } catch {
      setError("The export request could not be completed. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <SelectionContext.Provider value={{ selectedIds, setSelectedIds }}>
      <section className="mb-5 space-y-4 border border-sand-300 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-xl text-navy-900">Pirate Ship CSV export</h2>
            <p className="mt-1 text-sm text-ink-600">
              Export paid, unshipped orders only, including Miami local delivery. Incomplete addresses must be corrected before download.
            </p>
            <ol className="mt-3 list-inside list-decimal space-y-1 text-xs leading-relaxed text-ink-500">
              <li>Download the CSV and upload it to{" "}
                <a
                  href="https://www.pirateship.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-navy-800 underline decoration-gold-500 underline-offset-2"
                >
                  Pirate Ship
                </a>.
              </li>
              <li>Purchase labels in Pirate Ship, then enter each carrier and tracking number in the EYC order details.</li>
              <li>Shipping confirmation is handled when tracking is saved; exporting alone does not fulfill or email.</li>
            </ol>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
            <button
              type="button"
              disabled={pending || selectedIds.length === 0}
              onClick={() => exportOrders({ mode: "selected", orderIds: selectedIds })}
              className="border border-navy-900 bg-navy-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-ivory-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Export selected ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => exportOrders({ mode: "all" })}
              className="border border-navy-900 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-navy-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Export all eligible awaiting shipment
            </button>
          </div>
        </div>
        {message && <p role="status" className="text-sm text-green-800">{message}</p>}
        {error && <p role="alert" className="text-sm text-[#8f3526]">{error}</p>}
        {issues.length > 0 && (
          <ul className="space-y-1 text-sm text-[#8f3526]">
            {issues.map((issue) => (
              <li key={`${issue.orderId}-${issue.orderNumber}`}>
                <Link
                  href={`/admin/orders/${issue.orderId}`}
                  className="font-semibold underline underline-offset-2"
                >
                  {issue.orderNumber}
                </Link>
                {issue.missingFields
                  ? ` — correct: ${issue.missingFields.join(", ")}`
                  : issue.issue
                    ? ` — ${issue.issue}`
                    : ""}
              </li>
            ))}
          </ul>
        )}
        {confirmationRequest && previouslyExported.length > 0 && (
          <div className="border border-[#d8b25c] bg-ivory-100 p-3" role="alert">
            <p className="text-sm font-semibold text-navy-900">
              These orders were exported before. Confirm only if you intend to export them again.
            </p>
            <ul className="mt-2 text-xs text-ink-600">
              {previouslyExported.map((order) => (
                <li key={order.orderId}>
                  {order.orderNumber} — last exported{" "}
                  {order.lastExportedAt
                    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" })
                        .format(new Date(order.lastExportedAt))
                    : "date not recorded"}
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={pending}
              onClick={() => exportOrders({ ...confirmationRequest, allowReexport: true })}
              className="mt-3 border border-navy-900 bg-navy-900 px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-ivory-50 disabled:opacity-50"
            >
              Confirm re-export
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmationRequest(null);
                setPreviouslyExported([]);
              }}
              className="ml-3 mt-3 px-3 py-2 text-xs font-semibold text-navy-900 underline underline-offset-2"
            >
              Cancel
            </button>
          </div>
        )}
        {pending && <p role="status" className="text-xs text-ink-500">Preparing export…</p>}
      </section>
      {children}
    </SelectionContext.Provider>
  );
}
