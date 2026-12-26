import type { EffectiveLine } from "@/lib/ledger-compute";
import { recurringBillPaidCents } from "@/lib/ledger-compute";
import {
  BILL_PRICE_CREEP_THRESHOLD,
  UTILITY_SEASONAL_GRACE_DAYS,
  billDueGraceEndDate,
  isBillMissedAsOf,
  isUtilityBill,
  type RecurringBillShape,
  utilitySeasonalGraceDays,
  weekendAdjustedDueDate,
} from "@/lib/mtd-bill-due";
import { formatUsd } from "@/lib/money";

export type MtdAttentionKind =
  | "uncategorized_import"
  | "bill_price_creep"
  | "bill_missed_due"
  | "unlinked_refund";

export type MtdAttentionItem = {
  kind: MtdAttentionKind;
  id: string;
  title: string;
  detail: string;
  href: string;
};

export type BuildMtdAttentionInput = {
  year: number;
  month: number;
  asOf: string;
  monthStart: string;
  ledgerEndDate: string;
  lines: EffectiveLine[];
  recurringBills: (RecurringBillShape & { id: number })[];
  paidThresholdFraction: number;
  /** Refund offsets not yet linked to a purchase (user must confirm). */
  unlinkedRefundMasterIds?: string[];
};

export function isUncategorizedImport(line: EffectiveLine): boolean {
  return (
    line.bucket === "Uncategorized" &&
    line.source !== "manual" &&
    !line.excluded &&
    line.kind === "expense"
  );
}

export function billPaymentLines(
  lines: EffectiveLine[],
  bucket: string,
  expectedAmountCents: number
): EffectiveLine[] {
  if (expectedAmountCents <= 0) return [];
  const lo = Math.round(expectedAmountCents * 0.75);
  const hi = Math.round(expectedAmountCents * 1.25);
  return lines.filter((l) => {
    if (
      l.bucket !== bucket ||
      l.kind !== "expense" ||
      l.amountUsdCents >= 0 ||
      l.spendClass !== "fixed" ||
      l.oneOff
    ) {
      return false;
    }
    const abs = Math.abs(l.amountUsdCents);
    return abs >= lo && abs <= hi;
  });
}

export function detectBillPriceCreep(
  lines: EffectiveLine[],
  bill: RecurringBillShape
): { actualCents: number } | null {
  const payments = billPaymentLines(
    lines,
    bill.bucket,
    bill.expectedAmountCents
  );
  if (payments.length === 0) return null;
  const threshold = Math.round(
    bill.expectedAmountCents * (1 + BILL_PRICE_CREEP_THRESHOLD)
  );
  let maxPaid = 0;
  for (const p of payments) {
    maxPaid = Math.max(maxPaid, Math.abs(p.amountUsdCents));
  }
  if (maxPaid > threshold) {
    return { actualCents: maxPaid };
  }
  return null;
}

function transactionsMonthHref(
  monthStart: string,
  ledgerEndDate: string,
  extra: Record<string, string>
): string {
  const params = new URLSearchParams({
    startDate: monthStart,
    endDate: ledgerEndDate,
    ...extra,
  });
  return `/transactions?${params.toString()}`;
}

export function buildMtdNeedsAttention(
  input: BuildMtdAttentionInput
): MtdAttentionItem[] {
  const items: MtdAttentionItem[] = [];
  const {
    year,
    month,
    asOf,
    monthStart,
    ledgerEndDate,
    lines,
    recurringBills,
    paidThresholdFraction,
  } = input;

  const unlinkedRefundIds = input.unlinkedRefundMasterIds ?? [];
  if (unlinkedRefundIds.length > 0) {
    items.push({
      kind: "unlinked_refund",
      id: "unlinked-refunds",
      title: `${unlinkedRefundIds.length} refund${
        unlinkedRefundIds.length === 1 ? "" : "s"
      } not netted to spend`,
      detail:
        "Review suggested purchase links on the dashboard so category totals reflect returns.",
      href: transactionsMonthHref(monthStart, ledgerEndDate, {
        kind: "refund_offset",
      }),
    });
  }

  const uncategorized = lines.filter(isUncategorizedImport);
  if (uncategorized.length > 0) {
    items.push({
      kind: "uncategorized_import",
      id: "uncategorized-imports",
      title: `${uncategorized.length} uncategorized import${
        uncategorized.length === 1 ? "" : "s"
      }`,
      detail: "Assign buckets so MTD totals stay trustworthy.",
      href: transactionsMonthHref(monthStart, ledgerEndDate, {
        uncategorizedOnly: "1",
      }),
    });
  }

  for (const bill of recurringBills) {
    const paidCents = recurringBillPaidCents(
      lines,
      bill.bucket,
      bill.expectedAmountCents
    );
    const paidEnough =
      paidCents >= bill.expectedAmountCents * paidThresholdFraction;

    const creep = detectBillPriceCreep(lines, bill);
    if (creep) {
      const pct = Math.round(
        ((creep.actualCents - bill.expectedAmountCents) /
          bill.expectedAmountCents) *
          100
      );
      items.push({
        kind: "bill_price_creep",
        id: `creep-${bill.id}`,
        title: `${bill.name} up ${pct}% vs expected`,
        detail: `Paid ${formatUsd(creep.actualCents)} vs budgeted ${formatUsd(
          bill.expectedAmountCents
        )}.`,
        href: transactionsMonthHref(monthStart, ledgerEndDate, {
          bucket: bill.bucket,
        }),
      });
    }

    if (isBillMissedAsOf(year, month, bill, asOf, paidEnough)) {
      const graceEnd = billDueGraceEndDate(year, month, bill);
      const nominal = weekendAdjustedDueDate(
        year,
        month,
        bill.expectedDayOfMonth
      );
      const graceBits: string[] = [];
      if (nominal.getDate() !== bill.expectedDayOfMonth) {
        graceBits.push("weekend-adjusted due");
      }
      if (isUtilityBill(bill) && utilitySeasonalGraceDays(month) > 0) {
        graceBits.push(
          `+${utilitySeasonalGraceDays(month)}d utility tolerance`
        );
      }
      const graceNote =
        graceBits.length > 0 ? ` (${graceBits.join("; ")})` : "";
      items.push({
        kind: "bill_missed_due",
        id: `missed-${bill.id}`,
        title: `${bill.name} not seen this month`,
        detail: `Grace through day ${graceEnd.getDate()}${graceNote}.`,
        href: transactionsMonthHref(monthStart, ledgerEndDate, {
          bucket: bill.bucket,
        }),
      });
    }
  }

  return items;
}

export const MTD_ATTENTION_RULES_SUMMARY = {
  priceCreepMinOverExpected: BILL_PRICE_CREEP_THRESHOLD,
  utilitySeasonalGraceDays: UTILITY_SEASONAL_GRACE_DAYS,
  weekendGrace: "Due Sat/Sun moves to Monday",
  uncategorizedScope: "Imported expenses still in Uncategorized",
} as const;