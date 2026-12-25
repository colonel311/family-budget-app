import type { SpendClass } from "@/db/schema";
import type { BudgetTables, CategoryLimitRow } from "@/lib/budget-tables";
import {
  getEffectiveLedgerFromTables,
  type EffectiveLine,
} from "@/lib/ledger-compute";
import {
  buildBucketSpendClassContextFromRows,
  isClassifiableExpense,
  resolveBucketSpendClass,
} from "@/lib/spend-class-compute";

/** Buckets that are system lanes, not household budget categories. */
export const SYSTEM_EXPENSE_BUCKETS = new Set([
  "Uncategorized",
  "Income",
  "Internal Transfer",
  "Credit Card Payoff",
  "Refunds",
]);

export function isHouseholdExpenseBucket(bucket: string): boolean {
  return !SYSTEM_EXPENSE_BUCKETS.has(bucket);
}

export function discoverHouseholdExpenseBuckets(
  lines: EffectiveLine[]
): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (!isClassifiableExpense(line)) continue;
    if (!isHouseholdExpenseBucket(line.bucket)) continue;
    found.add(line.bucket);
  }
  return [...found].sort((a, b) => a.localeCompare(b));
}

/**
 * Merge persisted `category_limits` with buckets seen on the effective ledger and
 * committed metadata (recurring bills, sinking funds) so limits follow real data.
 */
export function buildEffectiveCategoryLimits(
  tables: BudgetTables
): CategoryLimitRow[] {
  const ctx = buildBucketSpendClassContextFromRows(tables);
  const byBucket = new Map<string, CategoryLimitRow>();

  for (const row of tables.categoryLimits) {
    byBucket.set(row.bucket, { ...row });
  }

  const seedFixed = (bucket: string, monthlyLimitCents: number) => {
    if (byBucket.has(bucket)) return;
    byBucket.set(bucket, {
      id: 0,
      bucket,
      monthlyLimitCents,
      spendClass: "fixed",
    });
  };

  for (const bill of tables.recurringBills) {
    seedFixed(bill.bucket, bill.expectedAmountCents);
  }
  for (const fund of tables.sinkingFunds) {
    seedFixed(fund.bucket, fund.monthlyReserveCents);
  }

  const allLines = getEffectiveLedgerFromTables(tables, {});
  for (const bucket of discoverHouseholdExpenseBuckets(allLines)) {
    if (byBucket.has(bucket)) continue;
    byBucket.set(bucket, {
      id: 0,
      bucket,
      monthlyLimitCents: 0,
      spendClass: resolveBucketSpendClass(bucket, ctx),
    });
  }

  return [...byBucket.values()].sort((a, b) =>
    a.bucket.localeCompare(b.bucket)
  );
}

export function expectedCommittedBucketCents(
  tables: BudgetTables,
  bucket: string,
  effectiveLimits?: CategoryLimitRow[]
): number {
  const bills = tables.recurringBills.filter((b) => b.bucket === bucket);
  if (bills.length > 0) {
    return bills.reduce((sum, b) => sum + b.expectedAmountCents, 0);
  }
  const limits = effectiveLimits ?? buildEffectiveCategoryLimits(tables);
  const lim = limits.find((l) => l.bucket === bucket);
  return lim?.spendClass === "fixed" ? lim.monthlyLimitCents : 0;
}

export function filterLimitsBySpendClass(
  limits: CategoryLimitRow[],
  spendClass: SpendClass
): CategoryLimitRow[] {
  return limits.filter((l) => (l.spendClass ?? "variable") === spendClass);
}