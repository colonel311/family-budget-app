import type { EffectiveLine } from "@/lib/ledger";
import type { SpendClass } from "@/db/schema";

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

export type FixedExpenseProposal = {
  proposalKey: string;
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

export function buildProposalKey(bucket: string, merchant: string): string {
  return `${bucket.trim().toLowerCase()}|${merchant.trim().toLowerCase()}`;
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

export function detectFixedExpenseProposals(
  lines: ProposalLineInput[],
  opts: { minConfidence?: number } = {}
): FixedExpenseProposal[] {
  const minConfidence = opts.minConfidence ?? 0;
  const groups = new Map<string, ProposalLineInput[]>();

  for (const line of lines) {
    if (!isProposalExpenseLine(line)) continue;
    const merchant = stableMerchant(line);
    const key = buildProposalKey(line.bucket, merchant);
    const list = groups.get(key) ?? [];
    list.push(line);
    groups.set(key, list);
  }

  const proposals: FixedExpenseProposal[] = [];

  for (const [, groupLines] of groups) {
    const bucket = groupLines[0].bucket;
    const merchant = stableMerchant(groupLines[0]);

    const alreadyFixed = groupLines.every((l) => l.spendClass === "fixed");
    if (alreadyFixed) continue;

    const byMonth = new Map<string, ProposalLineInput>();
    for (const line of groupLines) {
      const mk = monthKey(line.date);
      if (!byMonth.has(mk)) byMonth.set(mk, line);
    }
    const monthsSeen = [...byMonth.keys()].sort();
    if (monthsSeen.length < MIN_DISTINCT_MONTHS) continue;

    const dates = [...byMonth.values()].map((l) => l.date).sort();
    const cadence = evaluateMonthlyCadence(dates);
    if (!cadence.ok) continue;

    const absAmounts = [...byMonth.values()].map((l) =>
      Math.abs(l.amountUsdCents)
    );
    if (!amountsWithinTolerance(absAmounts)) continue;

    const typicalAmountCents = median(absAmounts);
    const reasons: string[] = [
      `Seen in ${monthsSeen.length} distinct months`,
      cadence.detail,
      `Amounts within max($${(AMOUNT_TOLERANCE_CENTS / 100).toFixed(0)}, ${AMOUNT_TOLERANCE_RATIO * 100}% of median)`,
    ];

    let confidence = 0.45;
    confidence += Math.min(0.25, (monthsSeen.length - MIN_DISTINCT_MONTHS) * 0.05);
    if (cadence.typicalDayOfMonth !== undefined) confidence += 0.15;
    if (absAmounts.length >= MIN_DISTINCT_MONTHS) confidence += 0.1;
    confidence = Math.min(0.95, Math.round(confidence * 100) / 100);

    if (confidence < minConfidence) continue;

    proposals.push({
      proposalKey: buildProposalKey(bucket, merchant),
      merchant,
      bucket,
      suggestedSpendClass: "fixed",
      confidence,
      reasons,
      typicalAmountCents,
      typicalDayOfMonth: cadence.typicalDayOfMonth,
      monthsSeen,
    });
  }

  return proposals.sort((a, b) => b.confidence - a.confidence);
}