import { execSync } from "node:child_process";
import { getDbPath, getSqlite } from "./client";
import { LEGACY_DEFAULT_ACCOUNTS } from "./legacy-accounts";
import { seedCommitmentDemoBuckets } from "./seed-commitment-demo";
import { deterministicId } from "@/lib/import-csv";

function runMigrate() {
  execSync("npx tsx src/db/migrate.ts", { stdio: "inherit" });
}

type SeedTxn = {
  date: string;
  account: string;
  merchant: string;
  description: string;
  amountCents: number;
  sourceId: string;
};

const SOURCE = "seed";

function insertMaster(
  sqlite: ReturnType<typeof getSqlite>,
  txn: SeedTxn,
  importedAt: string
) {
  const sourceId = txn.sourceId;
  const id = deterministicId(SOURCE, sourceId);
  sqlite
    .prepare(
      `INSERT OR IGNORE INTO master_transactions
      (id, date, account, merchant_raw, description_raw, amount_usd_cents, source, source_id, imported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      txn.date,
      txn.account,
      txn.merchant,
      txn.description,
      txn.amountCents,
      SOURCE,
      sourceId,
      importedAt
    );
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function dateStr(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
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
  const year = 2025;
  let serial = 0;

  const txns: SeedTxn[] = [];

  const add = (
    y: number,
    m: number,
    d: number,
    account: string,
    merchant: string,
    description: string,
    amountCents: number
  ) => {
    serial += 1;
    txns.push({
      date: dateStr(y, m, d),
      account,
      merchant,
      description,
      amountCents,
      sourceId: `seed-${serial}`,
    });
  };

  for (let m = 1; m <= 12; m++) {
    add(year, m, 1, "Chase Checking", "ACME CORP PAYROLL", "Direct deposit", 485000);
    add(year, m, 5, "Chase Sapphire", "COSTCO WHOLESALE", "Groceries", -14500 - m * 20);
    add(year, m, 7, "Chase Sapphire", "WHOLE FOODS", "Groceries", -8200 - (m % 3) * 150);
    add(year, m, 9, "Chase Sapphire", "TRADER JOES", "Groceries", -6400);
    add(year, m, 12, "Chase Sapphire", "SHELL OIL", "Gas", -5200 - m * 30);
    add(year, m, 15, "Chase Sapphire", "CHEVRON", "Gas", -4800);
    add(year, m, 4, "Chase Sapphire", "AMAZON MKTPLACE", "Household", -3500 - m * 45);
    add(year, m, 18, "Chase Sapphire", "TARGET", "Household", -4200);
    add(year, m, 22, "Chase Sapphire", "STARBUCKS", "Dining", -680);
    add(year, m, 8, "Chase Sapphire", "CHIPOTLE", "Dining", -4200);
    add(year, m, 16, "Chase Sapphire", "LOCAL BISTRO", "Dining", -7800);
    add(year, m, 3, "Chase Checking", "CHASE AUTO PAY", "Credit card payment", -21000 - m * 200);
    add(year, m, 10, "Chase Checking", "COMCAST", "Internet", -8999);
    add(year, m, 12, "Chase Checking", "DUKE ENERGY", "Electric", -13500 - (m % 4) * 300);
    add(year, m, 2, "Chase Checking", "STATE FARM", "Auto insurance", -14200);
    add(year, m, 15, "Chase Checking", "ALLY AUTO PAY", "Auto loan payment", -38666);
    add(year, m, 20, "Ally Savings", "ALLY BANK TRANSFER", "To savings", -50000);
    add(year, m, 20, "Chase Checking", "ALLY BANK TRANSFER", "From checking", -50000);
    if (m === 3) {
      add(year, m, 25, "Chase Sapphire", "PEDS URGENT CARE", "Medical one-off", -42500);
    }
    if (m === 6) {
      add(year, m, 14, "Chase Sapphire", "HOME DEPOT", "AC repair", -68000);
    }
    if (m === 9) {
      add(year, m, 6, "Chase Checking", "BONUS PAYROLL", "Quarterly bonus", 250000);
    }
    for (const demo of seedCommitmentDemoBuckets) {
      add(
        year,
        m,
        demo.dayOfMonth,
        demo.account,
        demo.merchant,
        demo.description,
        demo.amountCents
      );
    }
  }

  for (const t of txns) {
    insertMaster(sqlite, t, importedAt);
  }

  const rules = [
    ["costco", "Groceries", "expense"],
    ["whole foods", "Groceries", "expense"],
    ["trader joe", "Groceries", "expense"],
    ["shell", "Gas", "expense"],
    ["chevron", "Gas", "expense"],
    ["amazon", "Household", "expense"],
    ["target", "Household", "expense"],
    ["starbucks", "Dining Out", "expense"],
    ["chipotle", "Dining Out", "expense"],
    ["bistro", "Dining Out", "expense"],
    ["comcast", "Internet", "expense"],
    ["duke energy", "Utilities", "expense"],
    ["state farm", "Auto Insurance", "expense"],
    ["payroll", "Income", "income"],
    ["bonus payroll", "Income", "income"],
    ["auto pay", "Credit Card Payoff", "cc_payment"],
    ["ally bank transfer", "Internal Transfer", "transfer"],
    ["ally auto", "Auto Loan", "expense"],
    ["peds urgent", "Medical", "expense"],
    ["home depot", "Home Maintenance", "expense"],
    ...seedCommitmentDemoBuckets.map(
      (d) => [d.rulePattern, d.bucket, "expense"] as const
    ),
  ] as const;

  const insertRule = sqlite.prepare(
    `INSERT INTO categorization_rules (pattern, match_field, bucket, kind, priority)
     VALUES (?, 'merchant', ?, ?, ?)`
  );
  rules.forEach(([pattern, bucket, kind], i) => {
    insertRule.run(pattern, bucket, kind, 50 + i);
  });

  const insertAccount = sqlite.prepare(
    `INSERT INTO accounts (name, type) VALUES (?, ?)`
  );
  for (const row of LEGACY_DEFAULT_ACCOUNTS) {
    insertAccount.run(row.name, row.type);
  }

  sqlite
    .prepare(
      `INSERT INTO budget_settings (id, monthly_net_cash_target_cents) VALUES (1, ?)`
    )
    .run(50000);

  const limits = [
    ["Groceries", 90000, "variable"],
    ["Gas", 35000, "variable"],
    ["Household", 45000, "variable"],
    ["Dining Out", 35000, "variable"],
    ["Internet", 8999, "fixed"],
    ["Utilities", 15000, "fixed"],
    ["Auto Insurance", 14200, "fixed"],
    ["Auto Loan", 38666, "fixed"],
    ...seedCommitmentDemoBuckets.map(
      (d) => [d.bucket, d.monthlyLimitCents, "fixed"] as const
    ),
  ] as const;
  const insertLimit = sqlite.prepare(
    `INSERT INTO category_limits (bucket, monthly_limit_cents, spend_class) VALUES (?, ?, ?)`
  );
  for (const [bucket, cents, spendClass] of limits) {
    insertLimit.run(bucket, cents, spendClass);
  }

  const bills = [
    ["Internet (Comcast)", "Internet", 8999, 10],
    ["Electric (Duke)", "Utilities", 14000, 12],
    ["Auto insurance", "Auto Insurance", 14200, 2],
  ];
  const insertBill = sqlite.prepare(
    `INSERT INTO recurring_bills (name, bucket, expected_amount_cents, expected_day_of_month) VALUES (?, ?, ?, ?)`
  );
  for (const row of bills) {
    insertBill.run(...row);
  }

  const autoBill = insertBill.run(
    "Auto loan (Ally)",
    "Auto Loan",
    38666,
    15
  );
  const autoBillId = Number(autoBill.lastInsertRowid);

  const insertLoan = sqlite.prepare(
    `INSERT INTO loans (
      name, lender, original_principal_cents, current_balance_cents,
      annual_rate_bps, monthly_payment_cents, term_months, origination_date,
      interest_paid_prior_cents, payment_bucket, recurring_bill_id, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertLoan.run(
    "Family SUV",
    "Ally Financial",
    2245000,
    1875000,
    599,
    38666,
    60,
    "2023-06-15",
    412000,
    "Auto Loan",
    autoBillId,
    "Seeded example — balances are illustrative.",
    importedAt,
    importedAt
  );

  const funds = [
    ["Home maintenance reserve", "Home Maintenance", 20000],
    ["Auto insurance sinking", "Auto Insurance", 14200],
  ];
  const insertFund = sqlite.prepare(
    `INSERT INTO sinking_funds (name, bucket, monthly_reserve_cents) VALUES (?, ?, ?)`
  );
  for (const row of funds) {
    insertFund.run(...row);
  }

  sqlite
    .prepare(
      `INSERT INTO transaction_overrides (master_transaction_id, bucket, kind, one_off, excluded, updated_at)
       SELECT id, 'Medical', 'expense', 1, 0, ?
       FROM master_transactions WHERE merchant_raw LIKE '%PEDS URGENT%'`
    )
    .run(importedAt);

  sqlite
    .prepare(
      `INSERT INTO transaction_overrides (master_transaction_id, bucket, kind, one_off, excluded, updated_at)
       SELECT id, 'Home Maintenance', 'expense', 1, 0, ?
       FROM master_transactions WHERE merchant_raw LIKE '%HOME DEPOT%' AND amount_usd_cents < -50000`
    )
    .run(importedAt);

  console.log(`Seeded ${txns.length} transactions into ${dbPath}`);
}

main();