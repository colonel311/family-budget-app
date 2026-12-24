import { daysInMonth, parseIsoDate } from "@/lib/dates";

/** Minimum overage vs expected before flagging bill price creep (5%). */
export const BILL_PRICE_CREEP_THRESHOLD = 0.05;

/** Extra calendar days after the nominal due date for utility bills in seasonal months. */
export const UTILITY_SEASONAL_GRACE_DAYS = 5;

const UTILITY_BUCKET_RE = /utilities|electric|water|sewer|gas\s*\(|power/i;
const UTILITY_NAME_RE = /electric|duke|energy|water|utility|gas\s+co/i;

/** Winter and summer months get longer utility due tolerance (heating / AC swings). */
const UTILITY_SEASONAL_MONTHS = new Set([1, 2, 3, 6, 7, 8, 11, 12]);

export type RecurringBillShape = {
  name: string;
  bucket: string;
  expectedAmountCents: number;
  expectedDayOfMonth: number;
};

export function isUtilityBill(bill: RecurringBillShape): boolean {
  return (
    UTILITY_BUCKET_RE.test(bill.bucket) || UTILITY_NAME_RE.test(bill.name)
  );
}

/** Nominal due calendar day, clamped to month length, then weekend-adjusted (due moves to Monday). */
export function weekendAdjustedDueDate(
  year: number,
  month: number,
  expectedDayOfMonth: number
): Date {
  const dim = daysInMonth(year, month);
  const day = Math.min(Math.max(1, expectedDayOfMonth), dim);
  const due = new Date(year, month - 1, day);
  const dow = due.getDay();
  if (dow === 6) due.setDate(due.getDate() + 2);
  else if (dow === 0) due.setDate(due.getDate() + 1);
  return due;
}

export function utilitySeasonalGraceDays(month: number): number {
  return UTILITY_SEASONAL_MONTHS.has(month) ? UTILITY_SEASONAL_GRACE_DAYS : 0;
}

/** Last calendar day the bill is still considered on time (inclusive). */
export function billDueGraceEndDate(
  year: number,
  month: number,
  bill: RecurringBillShape
): Date {
  const end = weekendAdjustedDueDate(year, month, bill.expectedDayOfMonth);
  if (isUtilityBill(bill)) {
    end.setDate(end.getDate() + utilitySeasonalGraceDays(month));
  }
  return end;
}

export function isBillMissedAsOf(
  year: number,
  month: number,
  bill: RecurringBillShape,
  asOfIso: string,
  paidEnough: boolean
): boolean {
  if (paidEnough) return false;
  const asOf = parseIsoDate(asOfIso);
  const graceEnd = billDueGraceEndDate(year, month, bill);
  return asOf.getTime() > graceEnd.getTime();
}

export function recurringBillDueStatus(
  year: number,
  month: number,
  bill: RecurringBillShape,
  asOfIso: string,
  paidCents: number,
  paidThresholdFraction: number
): "paid" | "pending" | "overdue" {
  const paidEnough = paidCents >= bill.expectedAmountCents * paidThresholdFraction;
  if (paidEnough) return "paid";
  if (isBillMissedAsOf(year, month, bill, asOfIso, false)) return "overdue";
  return "pending";
}