import type { Order } from "@/db/schema";

export const REPORT_TIME_ZONE = "America/New_York";

export type ReportingRange = {
  start: Date;
  endExclusive: Date;
  startKey: string;
  endKey: string;
};

export type DailySalesRow = {
  dateKey: string;
  orders: number;
  units: number;
  productCents: number;
  shippingCents: number;
  totalCents: number;
};

export type ProductSalesRow = {
  name: string;
  variant: string;
  quantity: number;
  revenueCents: number;
};

export type ReconciliationRow = {
  orderNumber: string;
  dateKey: string;
  units: number;
  paidCents: number | null;
};

export type SalesReport = {
  range: ReportingRange;
  paidOrders: number;
  unitsSold: number;
  productSalesCents: number;
  shippingCents: number;
  discountCents: number;
  taxCents: number;
  additionalFeeCents: number;
  refundsOnPeriodOrdersCents: number;
  refundsOlderOrdersCents: number;
  grossPaymentsCents: number;
  netCollectedCents: number | null;
  daily: DailySalesRow[];
  products: ProductSalesRow[];
  reconciliation: ReconciliationRow[];
  limitations: string[];
};

function parseDateKey(key: string): [number, number, number] {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(key);
  if (!match) throw new Error(`Invalid date: ${key}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function dateKeyInZone(date: Date, timeZone = REPORT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addDaysKey(key: string, days: number): string {
  const [year, month, day] = parseDateKey(key);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function weekdayKey(key: string): number {
  const [year, month, day] = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function zonedWallTimeToUtc(key: string, hour = 0, minute = 0, second = 0): Date {
  const [year, month, day] = parseDateKey(key);
  const wallTimeUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let candidate = wallTimeUtc;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: REPORT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(candidate));
    const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
    const representedWallTime = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour) % 24,
      Number(values.minute),
      Number(values.second),
    );
    const correction = wallTimeUtc - representedWallTime;
    const nextCandidate = candidate + correction;
    if (nextCandidate === candidate) break;
    candidate = nextCandidate;
  }

  return new Date(candidate);
}

export function createReportingRange(startKey: string, endInclusiveKey: string): ReportingRange {
  return {
    start: zonedWallTimeToUtc(startKey),
    endExclusive: zonedWallTimeToUtc(addDaysKey(endInclusiveKey, 1)),
    startKey,
    endKey: endInclusiveKey,
  };
}

export function getLatestCompletedWeek(now = new Date()): ReportingRange {
  const today = dateKeyInZone(now);
  let endKey = today;
  while (weekdayKey(endKey) !== 5) endKey = addDaysKey(endKey, -1);
  if (endKey === today && now < zonedWallTimeToUtc(today, 0, 0, 0)) {
    endKey = addDaysKey(endKey, -7);
  }
  const startKey = addDaysKey(endKey, -7);
  return createReportingRange(startKey, addDaysKey(endKey, -1));
}

export function getCurrentWeek(now = new Date()): ReportingRange {
  const today = dateKeyInZone(now);
  let startKey = today;
  while (weekdayKey(startKey) !== 5) startKey = addDaysKey(startKey, -1);
  const endKey = addDaysKey(startKey, 6);
  return createReportingRange(startKey, endKey);
}

export function getMonthlyRange(now = new Date(), monthOffset = 0): ReportingRange {
  const today = dateKeyInZone(now);
  const [year, month] = today.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + monthOffset, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth();
  const startKey = `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-01`;
  const next = new Date(Date.UTC(targetYear, targetMonth + 1, 1));
  const nextKey = next.toISOString().slice(0, 10);
  const endExclusive = zonedWallTimeToUtc(nextKey);
  return {
    start: zonedWallTimeToUtc(startKey),
    endExclusive,
    startKey,
    endKey: addDaysKey(nextKey, -1),
  };
}

function cents(value: number | null | undefined): number {
  return Number.isSafeInteger(value) ? value! : 0;
}

export function calculateSalesReport(range: ReportingRange, orders: Order[], olderRefunds: Order[] = []): SalesReport {
  const paidByOrderNumber = new Map<string, Order>();
  for (const order of orders) {
    if (!["paid", "refunded", "partially_refunded"].includes(order.paymentStatus)) continue;
    if (!order.paymentDate) continue;
    if (order.paymentDate < range.start || order.paymentDate >= range.endExclusive) continue;
    if (!paidByOrderNumber.has(order.orderNumber)) paidByOrderNumber.set(order.orderNumber, order);
  }
  const paid = [...paidByOrderNumber.values()];

  const daily = new Map<string, DailySalesRow>();
  for (let key = range.startKey; key <= range.endKey; key = addDaysKey(key, 1)) {
    daily.set(key, { dateKey: key, orders: 0, units: 0, productCents: 0, shippingCents: 0, totalCents: 0 });
  }

  const productMap = new Map<string, ProductSalesRow>();
  const reconciliation: ReconciliationRow[] = [];
  let unitsSold = 0;
  let productSalesCents = 0;
  let shippingCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  let additionalFeeCents = 0;
  let grossPaymentsCents = 0;
  let grossAvailable = true;
  let additionalFeesAvailable = true;
  let refundsOnPeriodOrdersCents = 0;
  let refundDataAvailable = true;

  for (const order of paid) {
    const paymentDate = order.paymentDate!;
    const dateKey = dateKeyInZone(paymentDate);
    const units = order.items.reduce((sum, item) => sum + item.qty, 0);
    const productCents = order.items.reduce((sum, item) => sum + item.priceCents * item.qty, 0);
    const orderShipping = cents(order.shippingFeeCents);
    const orderTotal = cents(order.amountPaidCents);

    unitsSold += units;
    productSalesCents += productCents;
    shippingCents += orderShipping;
    discountCents += cents(order.discountCents);
    taxCents += cents(order.taxCents);

    if (order.additionalFeeCents === undefined || order.additionalFeeCents === null) additionalFeesAvailable = false;
    else additionalFeeCents += cents(order.additionalFeeCents);

    if (order.amountPaidCents === undefined || order.amountPaidCents === null) grossAvailable = false;
    else grossPaymentsCents += cents(order.amountPaidCents);

    const refundCents = cents(order.refundCents);
    const refundedAt = order.refundedAt;
    if (refundedAt && refundedAt >= range.start && refundedAt < range.endExclusive) {
      refundsOnPeriodOrdersCents += refundCents;
    } else if (["refunded", "partially_refunded"].includes(order.paymentStatus)) {
      if (order.refundCents === undefined || !refundedAt) refundDataAvailable = false;
    }

    const row = daily.get(dateKey);
    if (row) {
      row.orders += 1;
      row.units += units;
      row.productCents += productCents;
      row.shippingCents += orderShipping;
      row.totalCents += orderTotal;
    }

    for (const item of order.items) {
      const variant = [item.size, item.color].filter(Boolean).join(" / ");
      const key = `${item.name}|${variant}`;
      const existing = productMap.get(key);
      if (existing) {
        existing.quantity += item.qty;
        existing.revenueCents += item.priceCents * item.qty;
      } else {
        productMap.set(key, { name: item.name, variant, quantity: item.qty, revenueCents: item.priceCents * item.qty });
      }
    }

    reconciliation.push({ orderNumber: order.orderNumber, dateKey, units, paidCents: order.amountPaidCents ?? null });
  }

  let refundsOlderOrdersCents = 0;
  for (const order of olderRefunds) {
    if (!order.refundedAt || order.refundedAt < range.start || order.refundedAt >= range.endExclusive) continue;
    refundsOlderOrdersCents += cents(order.refundCents);
  }

  const limitations: string[] = [];
  if (!grossAvailable) limitations.push("Some paid orders do not contain a recorded amountPaidCents value; unavailable payment amounts are omitted.");
  if (!additionalFeesAvailable) limitations.push("Additional-fee/tip fields are not recorded on every order; unavailable values are not represented as zero.");
  if (!refundDataAvailable) limitations.push("Refund amount or refund timestamp is unavailable for one or more refunded orders.");

  const netCollectedCents = grossAvailable
    ? grossPaymentsCents - refundsOnPeriodOrdersCents - refundsOlderOrdersCents
    : null;

  return {
    range,
    paidOrders: paid.length,
    unitsSold,
    productSalesCents,
    shippingCents,
    discountCents,
    taxCents,
    additionalFeeCents,
    refundsOnPeriodOrdersCents,
    refundsOlderOrdersCents,
    grossPaymentsCents,
    netCollectedCents,
    daily: [...daily.values()],
    products: [...productMap.values()].sort((a, b) => b.revenueCents - a.revenueCents || a.name.localeCompare(b.name)),
    reconciliation,
    limitations,
  };
}

export function resolveSalesReportRange(
  params: { mode?: string; start?: string; end?: string; month?: string },
  now = new Date(),
): ReportingRange {
  if (params.mode === "current") return getCurrentWeek(now);
  if (params.mode === "month") {
    const monthDate = params.month ? /^([0-9]{4})-([0-9]{2})$/.exec(params.month) : null;
    if (monthDate) {
      const [year, month] = [Number(monthDate[1]), Number(monthDate[2])];
      const startKey = `${year}-${String(month).padStart(2, "0")}-01`;
      const nextDate = new Date(Date.UTC(year, month, 1));
      const nextKey = nextDate.toISOString().slice(0, 10);
      return {
        start: zonedWallTimeToUtc(startKey),
        endExclusive: zonedWallTimeToUtc(nextKey),
        startKey,
        endKey: addDaysKey(nextKey, -1),
      };
    }
  }
  if (params.mode === "custom" && params.start && params.end) {
    try {
      return createReportingRange(params.start, params.end);
    } catch {
      return getLatestCompletedWeek(now);
    }
  }
  if (params.mode === "week" && params.start) {
    try {
      const startKey = params.start;
      return createReportingRange(startKey, addDaysKey(startKey, 6));
    } catch {
      return getLatestCompletedWeek(now);
    }
  }
  return getLatestCompletedWeek(now);
}

export function formatDateKey(key: string): string {
  const [year, month, day] = parseDateKey(key);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" })
    .format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatReportingRange(range: ReportingRange): string {
  return `${formatDateKey(range.startKey)} - ${formatDateKey(range.endKey)}`;
}
