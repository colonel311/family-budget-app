import { getDb } from "@/db/client";
import {
  accounts,
  budgetSettings,
  categorizationRules,
  categoryLimits,
  classificationDismissals,
  loans,
  masterTransactions,
  recurringBills,
  refundNetLinks,
  sinkingFunds,
  transactionOverrides,
  transactionSplits,
} from "@/db/schema";
import type { BudgetTables } from "@/lib/budget-tables";

export function loadBudgetTablesFromSqlite(): BudgetTables {
  const db = getDb();
  return {
    accounts: db.select().from(accounts).all(),
    masters: db.select().from(masterTransactions).all(),
    overrides: db.select().from(transactionOverrides).all(),
    splits: db.select().from(transactionSplits).all(),
    rules: db.select().from(categorizationRules).all(),
    settings: db.select().from(budgetSettings).get() ?? null,
    categoryLimits: db.select().from(categoryLimits).all(),
    recurringBills: db.select().from(recurringBills).all(),
    sinkingFunds: db.select().from(sinkingFunds).all(),
    loans: db.select().from(loans).all(),
    dismissals: db.select().from(classificationDismissals).all(),
    refundNetLinks: db.select().from(refundNetLinks).all(),
  };
}
