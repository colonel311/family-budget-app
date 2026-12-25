import { getDb } from "@/db/client";
import {
  budgetSettings,
  categoryLimits,
  recurringBills,
  sinkingFunds,
} from "@/db/schema";
import { buildEffectiveCategoryLimits } from "@/lib/category-limits-compute";
import { loadBudgetTablesFromSqlite } from "@/lib/sqlite-tables";
import {
  buildMtdSnapshotFromTables,
  buildYtdSnapshotFromTables,
  getEffectiveLedgerFromTables,
  merchantBreakdownYtdFromTables,
  reconcileTotalsFromTables,
  type LedgerFilters,
} from "@/lib/ledger-compute";
import { todayIsoDate } from "@/lib/dates";

export type {
  EffectiveLine,
  LedgerFilters,
  MtdSnapshot,
  SpendClass,
  YtdSankeyLink,
  YtdSankeyNode,
  YtdSnapshot,
} from "@/lib/ledger-compute";

export {
  accrualSpendCents,
  bucketHealth,
  bucketSpendCents,
  cashAccountFlowCents,
  isOnPace,
  recurringBillPaidCents,
  spendClassTotalCents,
  sumCents,
} from "@/lib/ledger-compute";

export function getEffectiveLedger(filters: LedgerFilters = {}) {
  return getEffectiveLedgerFromTables(loadBudgetTablesFromSqlite(), filters);
}

export function getBudgetSettings() {
  const db = getDb();
  return db.select().from(budgetSettings).get();
}

export function getCategoryLimits() {
  const tables = loadBudgetTablesFromSqlite();
  return buildEffectiveCategoryLimits(tables);
}

export function getPersistedCategoryLimits() {
  return getDb().select().from(categoryLimits).all();
}

export function getRecurringBills() {
  return getDb().select().from(recurringBills).all();
}

export function getSinkingFunds() {
  return getDb().select().from(sinkingFunds).all();
}

export function buildMtdSnapshot(
  year: number,
  month: number,
  asOf: string = todayIsoDate()
) {
  return buildMtdSnapshotFromTables(
    loadBudgetTablesFromSqlite(),
    year,
    month,
    asOf
  );
}

export function buildYtdSnapshot(year: number, asOf: string = todayIsoDate()) {
  return buildYtdSnapshotFromTables(loadBudgetTablesFromSqlite(), year, asOf);
}

export function merchantBreakdownYtd(
  year: number,
  bucket: string,
  asOf: string = todayIsoDate()
) {
  return merchantBreakdownYtdFromTables(
    loadBudgetTablesFromSqlite(),
    year,
    bucket,
    asOf
  );
}

export function reconcileTotals(
  year: number,
  month: number,
  asOf: string = todayIsoDate()
) {
  return reconcileTotalsFromTables(
    loadBudgetTablesFromSqlite(),
    year,
    month,
    asOf
  );
}