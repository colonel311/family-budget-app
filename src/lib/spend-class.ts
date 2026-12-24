import { getDb } from "@/db/client";
import { categoryLimits, recurringBills, sinkingFunds } from "@/db/schema";
import { buildBucketSpendClassContextFromRows } from "@/lib/spend-class-compute";

export type { SpendClass } from "@/db/schema";
export {
  SPEND_CLASS_LABELS,
  spendClassLabel,
  buildBucketSpendClassContextFromRows,
  resolveBucketSpendClass,
  isDiscretionarySpendBucket,
  isClassifiableExpense,
  resolveTransactionSpendClass,
  type ExpenseCadence,
  type BucketSpendClassContext,
  type SpendClassLineInput,
  type SpendClassSourceRows,
} from "@/lib/spend-class-compute";

export function buildBucketSpendClassContext() {
  const db = getDb();
  return buildBucketSpendClassContextFromRows({
    categoryLimits: db.select().from(categoryLimits).all(),
    recurringBills: db.select().from(recurringBills).all(),
    sinkingFunds: db.select().from(sinkingFunds).all(),
  });
}
