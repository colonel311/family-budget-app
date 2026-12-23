import { getDb } from "@/db/client";
import { recurringBills } from "@/db/schema";
import type { EffectiveLine } from "@/lib/ledger";
import type { SpendClass } from "@/db/schema";
import {
  buildBucketSpendClassContext,
  isDiscretionarySpendBucket,
  type BucketSpendClassContext,
} from "@/lib/spend-class";

/**
 * Amount consistency: each charge must be within max(5% of median, $5).
 * The dollar floor avoids flagging tiny subscriptions with penny drift;
 * the percent cap scales for larger bills.
 */
export const AMOUNT_TOLERANCE_CENTS = 500;
export const AMOUNT_TOLERANCE_RATIO = 0.05;

export const MIN_DISTINCT_MONTHS = 3;
export const GAP_DAYS_MIN = 28;
export const GAP_DAYS_MAX = 35;
export const DAY_OF_MONTH_SPREAD_MAX = 5;

export const MISSING_RECURRING_BILL_MERCHANT = "__missing_recurring_bill__";

export type CommitmentProposalKind = "missing_recurring_bill";

export type FixedExpenseProposal = {
  proposalKey: string;
  kind: CommitmentProposalKind;
  merchant: string;
  bucket: string;
  suggestedSpendClass: SpendClass;
  confidence: number;
  reasons: string[];
  typicalAmountCents: number;
  typicalDayOfMonth?: number;
  monthsSeen: string[];
};

export type ProposalLineInput = Pick<
  EffectiveLine,
  | "masterId"
  | "date"
  | "merchantRaw"
  | "merchantDisplay"
  | "bucket"
  | "kind"
  | "amountUsdCents"
  | "excluded"
  | "oneOff"
  | "spendClass"
>;

export type CommitmentProposalContext = {
  bucketCtx: BucketSpendClassContext;
  /** Buckets that already have a row in `recurring_bills`. */
  recurringBillBuckets: ReadonlySet<string>;
};

export function buildProposalKey(bucket: string, merchant: string): string {
  return `${bucket.trim().toLowerCase()}|${merchant.trim().toLowerCase()}`;
}

export function buildMissingRecurringBillProposalKey(bucket: string): string {
  return buildProposalKey(bucket, MISSING_RECURRING_BILL_MERCHANT);
}

function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function dayOfMonth(isoDate: string): number {
  return Number.parseInt(isoDate.slice(8, 10), 10);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function amountsWithinTolerance(absAmountsCents: number[]): boolean {
  if (absAmountsCents.length < 2) return true;
  const med = median(absAmountsCents);
  const tol = Math.max(AMOUNT_TOLERANCE_CENTS, Math.round(med * AMOUNT_TOLERANCE_RATIO));
  return absAmountsCents.every((a) => Math.abs(a - med) <= tol);
}

type CadenceResult = {
  ok: boolean;
  typicalDayOfMonth?: number;
  detail: string;
};

export function evaluateMonthlyCadence(isoDates: string[]): CadenceResult {
  if (isoDates.length < 2) {
    return { ok: false, detail: "Not enough dates for cadence" };
  }

  const days = isoDates.map(dayOfMonth);
  const minDay = Math.min(...days);
  const maxDay = Math.max(...days);
  const daySpread = maxDay - minDay;
  const typicalDay = Math.round(mean(days));

  if (daySpread <= DAY_OF_MONTH_SPREAD_MAX) {
    return {
      ok: true,
      typicalDayOfMonth: typicalDay,
      detail: `Charges cluster on days ${minDay}–${maxDay} (≈day ${typicalDay})`,
    };
  }

  const sorted = [...isoDates].sort();
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = Date.parse(`${sorted[i - 1]}T12:00:00Z`);
    const cur = Date.parse(`${sorted[i]}T12:00:00Z`);
    gaps.push(Math.round((cur - prev) / (24 * 60 * 60 * 1000)));
  }
  const gapMed = median(gaps);
  if (gapMed >= GAP_DAYS_MIN && gapMed <= GAP_DAYS_MAX) {
    return {
      ok: true,
      typicalDayOfMonth: typicalDay,
      detail: `Median spacing is ${gapMed} days (~monthly)`,
    };
  }

  return {
    ok: false,
    detail: `Day spread ${daySpread} and median gap ${gapMed} days do not look monthly`,
  };
}

function stableMerchant(line: ProposalLineInput): string {
  return line.merchantDisplay.trim() || line.merchantRaw.trim();
}

function isProposalExpenseLine(line: ProposalLineInput): boolean {
  return (
    !line.excluded &&
    !line.oneOff &&
    line.kind === "expense" &&
    line.amountUsdCents < 0 &&
    line.bucket !== "Uncategorized"
  );
}

function bucketExpenseLines(
  lines: ProposalLineInput[],
  bucket: string
): ProposalLineInput[] {
  return lines.filter((l) => isProposalExpenseLine(l) && l.bucket === bucket);
}

function dominantMerchant(lines: ProposalLineInput[]): string {
  const counts = new Map<string, number>();
  for (const line of lines) {
    const m = stableMerchant(line);
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  let best = "";
  let bestN = 0;
  for (const [m, n] of counts) {
    if (n > bestN) {
      best = m;
      bestN = n;
    }
  }
  return best;
}

function summarizeBucketCharges(lines: ProposalLineInput[]): {
  typicalAmountCents: number;
  typicalDayOfMonth?: number;
  monthsSeen: string[];
} {
  const byMonth = new Map<string, ProposalLineInput>();
  for (const line of lines) {
    const mk = monthKey(line.date);
    if (!byMonth.has(mk)) byMonth.set(mk, line);
  }
  const monthsSeen = [...byMonth.keys()].sort();
  const monthLines = [...byMonth.values()];
  const absAmounts = monthLines.map((l) => Math.abs(l.amountUsdCents));
  const dates = monthLines.map((l) => l.date).sort();
  const cadence = evaluateMonthlyCadence(dates);

  return {
    typicalAmountCents: median(absAmounts),
    typicalDayOfMonth: cadence.typicalDayOfMonth,
    monthsSeen,
  };
}

/**
 * Commitment suggestions only — never reclassify discretionary merchants from cadence.
 * Proposes adding a recurring bill when a committed bucket has no `recurring_bills` row.
 */
export function detectFixedExpenseProposals(
  lines: ProposalLineInput[],
  opts: {
    minConfidence?: number;
    context?: CommitmentProposalContext;
  } = {}
): FixedExpenseProposal[] {
  const minConfidence = opts.minConfidence ?? 0;
  const bucketCtx = opts.context?.bucketCtx ?? buildBucketSpendClassContext();
  const recurringBillBuckets =
    opts.context?.recurringBillBuckets ?? loadRecurringBillBuckets();

  const fixedBuckets = new Set<string>();
  for (const [bucket, spendClass] of bucketCtx.byBucket) {
    if (spendClass === "fixed" && !isDiscretionarySpendBucket(bucket, bucketCtx)) {
      fixedBuckets.add(bucket);
    }
  }

  const proposals: FixedExpenseProposal[] = [];

  for (const bucket of fixedBuckets) {
    if (recurringBillBuckets.has(bucket)) continue;
    if (isDiscretionarySpendBucket(bucket, bucketCtx)) continue;

    const bucketLines = bucketExpenseLines(lines, bucket);
    if (!bucketLines.length) continue;

    const { typicalAmountCents, typicalDayOfMonth, monthsSeen } =
      summarizeBucketCharges(bucketLines);
    const merchant = dominantMerchant(bucketLines) || bucket;

    const reasons = [
      "This bucket is treated as committed spend (must be funded)",
      "No recurring bill is linked in Settings for this bucket",
    ];
    if (monthsSeen.length >= MIN_DISTINCT_MONTHS) {
      reasons.push(`Charges seen in ${monthsSeen.length} distinct months`);
    }

    let confidence = 0.72;
    if (monthsSeen.length >= MIN_DISTINCT_MONTHS) confidence += 0.1;
    if (typicalDayOfMonth !== undefined) confidence += 0.08;
    confidence = Math.min(0.95, Math.round(confidence * 100) / 100);

    if (confidence < minConfidence) continue;

    proposals.push({
      proposalKey: buildMissingRecurringBillProposalKey(bucket),
      kind: "missing_recurring_bill",
      merchant,
      bucket,
      suggestedSpendClass: "fixed",
      confidence,
      reasons,
      typicalAmountCents,
      typicalDayOfMonth,
      monthsSeen,
    });
  }

  return proposals.sort((a, b) => b.confidence - a.confidence);
}

function loadRecurringBillBuckets(): Set<string> {
  const rows = getDb().select({ bucket: recurringBills.bucket }).from(recurringBills).all();
  return new Set(rows.map((r) => r.bucket));
}

export function buildCommitmentProposalContext(): CommitmentProposalContext {
  const rows = getDb().select({ bucket: recurringBills.bucket }).from(recurringBills).all();
  return {
    bucketCtx: buildBucketSpendClassContext(),
    recurringBillBuckets: new Set(rows.map((r) => r.bucket)),
  };
}