import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import {
  maxDateFromRows,
  referenceAsOfDateFromMax,
} from "@/lib/reference-date-compute";

export { maxDateFromRows, referenceAsOfDateFromMax };

let cachedMaxDate: string | null = null;

/** Clear after import or restore so reference month picks up new transaction dates. */
export function clearReferenceDateCache(): void {
  cachedMaxDate = null;
}

export function getMaxTransactionDate(): string | null {
  if (cachedMaxDate) return cachedMaxDate;
  const db = getDb();
  const row = db
    .select({ maxDate: sql<string>`max(${masterTransactions.date})` })
    .from(masterTransactions)
    .get();
  cachedMaxDate = row?.maxDate ?? null;
  return cachedMaxDate;
}

/** Use today when the current month has data; otherwise fall back to latest seeded/imported date. */
export function referenceAsOfDate(): string {
  return referenceAsOfDateFromMax(getMaxTransactionDate());
}

export function referenceYearMonth(): { year: number; month: number; asOf: string } {
  const asOf = referenceAsOfDate();
  const [y, m] = asOf.split("-").map(Number);
  return { year: y, month: m, asOf };
}