import { eq, inArray } from "drizzle-orm";
import { getDb, getSqlite } from "@/db/client";
import {
  budgetSettings,
  categoryLimits,
  loans,
  recurringBills,
  sinkingFunds,
} from "@/db/schema";
import type { SettingsPutBody } from "./settings-put-schema";

export class SettingsSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsSyncError";
  }
}

function syncRecurringBills(
  bills: NonNullable<SettingsPutBody["recurringBills"]>
): void {
  const db = getDb();
  const existingRows = db
    .select({ id: recurringBills.id })
    .from(recurringBills)
    .all();
  const existingIds = new Set(existingRows.map((r) => r.id));
  const retainedIds = new Set<number>();

  for (const bill of bills) {
    if (bill.id !== undefined) {
      if (!existingIds.has(bill.id)) {
        throw new SettingsSyncError(
          `Recurring bill id ${bill.id} was not found.`
        );
      }
      db.update(recurringBills)
        .set({
          name: bill.name,
          bucket: bill.bucket,
          expectedAmountCents: bill.expectedAmountCents,
          expectedDayOfMonth: bill.expectedDayOfMonth,
        })
        .where(eq(recurringBills.id, bill.id))
        .run();
      retainedIds.add(bill.id);
      continue;
    }

    const inserted = db
      .insert(recurringBills)
      .values({
        name: bill.name,
        bucket: bill.bucket,
        expectedAmountCents: bill.expectedAmountCents,
        expectedDayOfMonth: bill.expectedDayOfMonth,
      })
      .run();
    retainedIds.add(Number(inserted.lastInsertRowid));
  }

  const idsToDelete = existingRows
    .map((r) => r.id)
    .filter((id) => !retainedIds.has(id));

  if (idsToDelete.length === 0) return;

  db.update(loans)
    .set({ recurringBillId: null })
    .where(inArray(loans.recurringBillId, idsToDelete))
    .run();
  db.delete(recurringBills)
    .where(inArray(recurringBills.id, idsToDelete))
    .run();
}

function syncSinkingFunds(
  funds: NonNullable<SettingsPutBody["sinkingFunds"]>
): void {
  const db = getDb();
  const existingRows = db
    .select({ id: sinkingFunds.id })
    .from(sinkingFunds)
    .all();
  const existingIds = new Set(existingRows.map((r) => r.id));
  const retainedIds = new Set<number>();

  for (const fund of funds) {
    if (fund.id !== undefined) {
      if (!existingIds.has(fund.id)) {
        throw new SettingsSyncError(`Sinking fund id ${fund.id} was not found.`);
      }
      db.update(sinkingFunds)
        .set({
          name: fund.name,
          bucket: fund.bucket,
          monthlyReserveCents: fund.monthlyReserveCents,
        })
        .where(eq(sinkingFunds.id, fund.id))
        .run();
      retainedIds.add(fund.id);
      continue;
    }

    const inserted = db
      .insert(sinkingFunds)
      .values({
        name: fund.name,
        bucket: fund.bucket,
        monthlyReserveCents: fund.monthlyReserveCents,
      })
      .run();
    retainedIds.add(Number(inserted.lastInsertRowid));
  }

  const idsToDelete = existingRows
    .map((r) => r.id)
    .filter((id) => !retainedIds.has(id));

  if (idsToDelete.length === 0) return;

  db.delete(sinkingFunds)
    .where(inArray(sinkingFunds.id, idsToDelete))
    .run();
}

/** Applies a validated settings PUT body inside one SQLite transaction. */
export function applySettingsPut(body: SettingsPutBody): void {
  const sqlite = getSqlite();
  const db = getDb();

  sqlite.transaction(() => {
    if (body.monthlyNetCashTargetCents !== undefined) {
      db.insert(budgetSettings)
        .values({
          id: 1,
          monthlyNetCashTargetCents: body.monthlyNetCashTargetCents,
        })
        .onConflictDoUpdate({
          target: budgetSettings.id,
          set: {
            monthlyNetCashTargetCents: body.monthlyNetCashTargetCents,
          },
        })
        .run();
    }

    if (body.categoryLimits) {
      for (const row of body.categoryLimits) {
        db.insert(categoryLimits)
          .values({
            bucket: row.bucket,
            monthlyLimitCents: row.monthlyLimitCents,
            spendClass: row.spendClass ?? "variable",
          })
          .onConflictDoUpdate({
            target: categoryLimits.bucket,
            set: {
              monthlyLimitCents: row.monthlyLimitCents,
              ...(row.spendClass !== undefined
                ? { spendClass: row.spendClass }
                : {}),
            },
          })
          .run();
      }
    }

    if (body.recurringBills) {
      syncRecurringBills(body.recurringBills);
    }

    if (body.sinkingFunds) {
      syncSinkingFunds(body.sinkingFunds);
    }
  })();
}