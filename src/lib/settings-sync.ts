import { eq, inArray } from "drizzle-orm";
import { getDb, getSqlite } from "@/db/client";
import {
  accounts,
  budgetSettings,
  categoryLimits,
  loans,
  masterTransactions,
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

function syncAccounts(
  rows: NonNullable<SettingsPutBody["accounts"]>
): void {
  const db = getDb();
  const sqlite = getSqlite();
  const existingRows = db
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .all();
  const existingById = new Map(existingRows.map((r) => [r.id, r.name]));
  const retainedIds = new Set<number>();
  const seenNames = new Set<string>();

  for (const row of rows) {
    const name = row.name.trim();
    const key = name.toLowerCase();
    if (seenNames.has(key)) {
      throw new SettingsSyncError(`Duplicate account name "${name}".`);
    }
    seenNames.add(key);

    if (row.id !== undefined) {
      const priorName = existingById.get(row.id);
      if (priorName === undefined) {
        throw new SettingsSyncError(`Account id ${row.id} was not found.`);
      }
      db.update(accounts)
        .set({ name, type: row.type })
        .where(eq(accounts.id, row.id))
        .run();
      if (priorName !== name) {
        db.update(masterTransactions)
          .set({ account: name })
          .where(eq(masterTransactions.account, priorName))
          .run();
      }
      retainedIds.add(row.id);
      continue;
    }

    const inserted = db
      .insert(accounts)
      .values({ name, type: row.type })
      .run();
    retainedIds.add(Number(inserted.lastInsertRowid));
  }

  const idsToDelete = existingRows
    .map((r) => r.id)
    .filter((id) => !retainedIds.has(id));

  for (const id of idsToDelete) {
    const name = existingById.get(id);
    if (!name) continue;
    const usage = sqlite
      .prepare(
        `SELECT COUNT(*) as c FROM master_transactions WHERE account = ?`
      )
      .get(name) as { c: number };
    if (usage.c > 0) {
      throw new SettingsSyncError(
        `Cannot remove account "${name}" — ${usage.c} transaction(s) still reference it.`
      );
    }
  }

  if (idsToDelete.length > 0) {
    db.delete(accounts)
      .where(inArray(accounts.id, idsToDelete))
      .run();
  }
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

    if (body.accounts) {
      syncAccounts(body.accounts);
    }
  })();
}