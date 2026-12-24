import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import { todayIsoDate } from "@/lib/dates";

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
  const today = todayIsoDate();
  const max = getMaxTransactionDate();
  if (!max) return today;
  const [ty, tm] = today.split("-").map(Number);
  const [my, mm] = max.split("-").map(Number);
  if (ty * 12 + tm <= my * 12 + mm) {
    return today > max ? max : today;
  }
  return max;
}

export function referenceYearMonth(): { year: number; month: number; asOf: string } {
  const asOf = referenceAsOfDate();
  const [y, m] = asOf.split("-").map(Number);
  return { year: y, month: m, asOf };
}