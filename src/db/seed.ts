import { execSync } from "node:child_process";
import { getDbPath, getSqlite } from "./client";
import { buildDemoSeedTables } from "@/lib/demo/seed-tables";

function runMigrate() {
  execSync("npx tsx src/db/migrate.ts", { stdio: "inherit" });
}

function main() {
  runMigrate();
  const sqlite = getSqlite();
  const dbPath = getDbPath();

  sqlite.exec("DELETE FROM transaction_splits");
  sqlite.exec("DELETE FROM transaction_overrides");
  sqlite.exec("DELETE FROM categorization_rules");
  sqlite.exec("DELETE FROM master_transactions");
  sqlite.exec("DELETE FROM category_limits");
  sqlite.exec("DELETE FROM loans");
  sqlite.exec("DELETE FROM recurring_bills");
  sqlite.exec("DELETE FROM sinking_funds");
  sqlite.exec("DELETE FROM budget_settings");
  sqlite.exec("DELETE FROM classification_dismissals");
  sqlite.exec("DELETE FROM accounts");

  const importedAt = new Date().toISOString();
  const tables = buildDemoSeedTables(importedAt);

  const insertMaster = sqlite.prepare(
    `INSERT OR IGNORE INTO master_transactions
      (id, date, account, merchant_raw, description_raw, amount_usd_cents, source, source_id, imported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const row of tables.masters) {
    insertMaster.run(
      row.id,
      row.date,
      row.account,
      row.merchantRaw,
      row.descriptionRaw,
      row.amountUsdCents,
      row.source,
      row.sourceId,
      row.importedAt
    );
  }

  const insertRule = sqlite.prepare(
    `INSERT INTO categorization_rules (pattern, match_field, bucket, kind, priority)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const rule of tables.rules) {
    insertRule.run(
      rule.pattern,
      rule.matchField,
      rule.bucket,
      rule.kind,
      rule.priority
    );
  }

  const insertAccount = sqlite.prepare(
    `INSERT INTO accounts (name, type) VALUES (?, ?)`
  );
  for (const row of tables.accounts) {
    insertAccount.run(row.name, row.type);
  }

  sqlite
    .prepare(
      `INSERT INTO budget_settings (id, monthly_net_cash_target_cents) VALUES (?, ?)`
    )
    .run(tables.settings!.id, tables.settings!.monthlyNetCashTargetCents);

  const insertLimit = sqlite.prepare(
    `INSERT INTO category_limits (bucket, monthly_limit_cents, spend_class) VALUES (?, ?, ?)`
  );
  for (const row of tables.categoryLimits) {
    insertLimit.run(row.bucket, row.monthlyLimitCents, row.spendClass);
  }

  const insertBill = sqlite.prepare(
    `INSERT INTO recurring_bills (name, bucket, expected_amount_cents, expected_day_of_month) VALUES (?, ?, ?, ?)`
  );
  for (const bill of tables.recurringBills) {
    insertBill.run(
      bill.name,
      bill.bucket,
      bill.expectedAmountCents,
      bill.expectedDayOfMonth
    );
  }

  const insertLoan = sqlite.prepare(
    `INSERT INTO loans (
      name, lender, original_principal_cents, current_balance_cents,
      annual_rate_bps, monthly_payment_cents, term_months, origination_date,
      interest_paid_prior_cents, payment_bucket, recurring_bill_id, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const loan of tables.loans) {
    insertLoan.run(
      loan.name,
      loan.lender,
      loan.originalPrincipalCents,
      loan.currentBalanceCents,
      loan.annualRateBps,
      loan.monthlyPaymentCents,
      loan.termMonths,
      loan.originationDate,
      loan.interestPaidPriorCents,
      loan.paymentBucket,
      loan.recurringBillId,
      loan.notes,
      loan.createdAt,
      loan.updatedAt
    );
  }

  const insertFund = sqlite.prepare(
    `INSERT INTO sinking_funds (name, bucket, monthly_reserve_cents) VALUES (?, ?, ?)`
  );
  for (const fund of tables.sinkingFunds) {
    insertFund.run(fund.name, fund.bucket, fund.monthlyReserveCents);
  }

  const insertOverride = sqlite.prepare(
    `INSERT INTO transaction_overrides (master_transaction_id, bucket, kind, one_off, excluded, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const ov of tables.overrides) {
    insertOverride.run(
      ov.masterTransactionId,
      ov.bucket,
      ov.kind,
      ov.oneOff ? 1 : 0,
      ov.excluded ? 1 : 0,
      ov.updatedAt
    );
  }

  console.log(`Seeded ${tables.masters.length} transactions into ${dbPath}`);
}

main();
