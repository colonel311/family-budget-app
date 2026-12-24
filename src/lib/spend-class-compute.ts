import { type SpendClass } from "@/db/schema";

export type { SpendClass } from "@/db/schema";

/** UI labels — DB still stores `fixed` | `variable` (committed vs discretionary). */
export const SPEND_CLASS_LABELS: Record<SpendClass, string> = {
  fixed: "Committed",
  variable: "Discretionary",
};

export function spendClassLabel(spendClass: SpendClass): string {
  return SPEND_CLASS_LABELS[spendClass];
}

/** Legacy alias — monthly cadence maps to fixed vs discretionary variable spend. */
export type ExpenseCadence = SpendClass;

export type BucketSpendClassContext = {
  /** Resolved class per bucket (recurring bills and limits merged). */
  byBucket: ReadonlyMap<string, SpendClass>;
};

export type SpendClassLineInput = {
  bucket: string;
  kind: string;
  amountUsdCents: number;
  excluded: boolean;
  spendClassOverride?: SpendClass | null;
};

export type SpendClassSourceRows = {
  categoryLimits: { bucket: string; spendClass?: SpendClass | null }[];
  recurringBills: { bucket: string }[];
  sinkingFunds: { bucket: string }[];
};

/**
 * Build bucket → class map: explicit `category_limits.spend_class`, then recurring
 * bills (always fixed), then sinking-fund buckets (monthly reserves → fixed).
 */
export function buildBucketSpendClassContextFromRows(
  rows: SpendClassSourceRows
): BucketSpendClassContext {
  const byBucket = new Map<string, SpendClass>();

  for (const lim of rows.categoryLimits) {
    byBucket.set(lim.bucket, lim.spendClass ?? "variable");
  }
  for (const bill of rows.recurringBills) {
    byBucket.set(bill.bucket, "fixed");
  }
  for (const fund of rows.sinkingFunds) {
    if (!byBucket.has(fund.bucket)) {
      byBucket.set(fund.bucket, "fixed");
    }
  }

  return { byBucket };
}

export function resolveBucketSpendClass(
  bucket: string,
  ctx: BucketSpendClassContext
): SpendClass {
  return ctx.byBucket.get(bucket) ?? "variable";
}

/** Discretionary buckets must never receive auto fixed/committed proposals. */
export function isDiscretionarySpendBucket(
  bucket: string,
  ctx: BucketSpendClassContext
): boolean {
  return resolveBucketSpendClass(bucket, ctx) === "variable";
}

export function isClassifiableExpense(line: SpendClassLineInput): boolean {
  return (
    !line.excluded && line.kind === "expense" && line.amountUsdCents < 0
  );
}

/** Bucket default plus optional per-transaction override from `transaction_overrides`. */
export function resolveTransactionSpendClass(
  line: SpendClassLineInput,
  ctx: BucketSpendClassContext
): SpendClass | null {
  if (!isClassifiableExpense(line)) {
    return null;
  }
  if (line.spendClassOverride) {
    return line.spendClassOverride;
  }
  return resolveBucketSpendClass(line.bucket, ctx);
}