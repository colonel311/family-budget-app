import { LEGACY_DEFAULT_ACCOUNTS } from "@/db/legacy-accounts";
import { seedCommitmentDemoBuckets } from "@/db/seed-commitment-demo";
import type { BudgetTables } from "@/lib/budget-tables";
import { deterministicId } from "@/lib/import-csv-parse";
import type { TransactionKind } from "@/db/schema";

const SOURCE = "seed";
const YEAR = 2025;

type SeedTxn = {
  date: string;
  account: string;
  merchant: string;
  description: string;
  amountCents: number;
  sourceId: string;
};

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function dateStr(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Same household sample used by `npm run db:seed`, as in-memory tables. */
export function buildDemoSeedTables(
  importedAt: string = "2025-12-31T12:00:00.000Z"
): BudgetTables {
  const txns: SeedTxn[] = [];
  let serial = 0;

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
    add(YEAR, m, 1, "Chase Checking", "ACME CORP PAYROLL", "Direct deposit", 485000);
    add(YEAR, m, 5, "Chase Sapphire", "COSTCO WHOLESALE", "Groceries", -14500 - m * 20);
    add(YEAR, m, 7, "Chase Sapphire", "WHOLE FOODS", "Groceries", -8200 - (m % 3) * 150);
    add(YEAR, m, 9, "Chase Sapphire", "TRADER JOES", "Groceries", -6400);
    add(YEAR, m, 12, "Chase Sapphire", "SHELL OIL", "Gas", -5200 - m * 30);
    add(YEAR, m, 15, "Chase Sapphire", "CHEVRON", "Gas", -4800);
    add(YEAR, m, 4, "Chase Sapphire", "AMAZON MKTPLACE", "Household", -3500 - m * 45);
    add(YEAR, m, 18, "Chase Sapphire", "TARGET", "Household", -4200);
    add(YEAR, m, 22, "Chase Sapphire", "STARBUCKS", "Dining", -680);
    add(YEAR, m, 8, "Chase Sapphire", "CHIPOTLE", "Dining", -4200);
    add(YEAR, m, 16, "Chase Sapphire", "LOCAL BISTRO", "Dining", -7800);
    add(YEAR, m, 3, "Chase Checking", "CHASE AUTO PAY", "Credit card payment", -21000 - m * 200);
    add(YEAR, m, 10, "Chase Checking", "COMCAST", "Internet", -8999);
    add(YEAR, m, 12, "Chase Checking", "DUKE ENERGY", "Electric", -13500 - (m % 4) * 300);
    add(YEAR, m, 2, "Chase Checking", "STATE FARM", "Auto insurance", -14200);
    add(YEAR, m, 15, "Chase Checking", "ALLY AUTO PAY", "Auto loan payment", -38666);
    add(YEAR, m, 20, "Ally Savings", "ALLY BANK TRANSFER", "To savings", -50000);
    add(YEAR, m, 20, "Chase Checking", "ALLY BANK TRANSFER", "From checking", -50000);
    if (m === 3) {
      add(YEAR, m, 25, "Chase Sapphire", "PEDS URGENT CARE", "Medical one-off", -42500);
    }
    if (m === 6) {
      add(YEAR, m, 14, "Chase Sapphire", "HOME DEPOT", "AC repair", -68000);
    }
    if (m === 9) {
      add(YEAR, m, 6, "Chase Checking", "BONUS PAYROLL", "Quarterly bonus", 250000);
    }
    for (const demo of seedCommitmentDemoBuckets) {
      add(
        YEAR,
        m,
        demo.dayOfMonth,
        demo.account,
        demo.merchant,
        demo.description,
        demo.amountCents
      );
    }
  }

  const masters = txns.map((txn) => ({
    id: deterministicId(SOURCE, txn.sourceId),
    date: txn.date,
    account: txn.account,
    merchantRaw: txn.merchant,
    descriptionRaw: txn.description,
    amountUsdCents: txn.amountCents,
    source: SOURCE,
    sourceId: txn.sourceId,
    importedAt,
  }));

  const ruleDefs = [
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

  const rules = ruleDefs.map(([pattern, bucket, kind], i) => ({
    id: i + 1,
    pattern,
    matchField: "merchant" as const,
    bucket,
    kind: kind as TransactionKind,
    priority: 50 + i,
  }));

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

  const categoryLimits = limits.map(([bucket, cents, spendClass], i) => ({
    id: i + 1,
    bucket,
    monthlyLimitCents: cents,
    spendClass,
  }));

  const recurringBills = [
    {
      id: 1,
      name: "Internet (Comcast)",
      bucket: "Internet",
      expectedAmountCents: 8999,
      expectedDayOfMonth: 10,
    },
    {
      id: 2,
      name: "Electric (Duke)",
      bucket: "Utilities",
      expectedAmountCents: 14000,
      expectedDayOfMonth: 12,
    },
    {
      id: 3,
      name: "Auto insurance",
      bucket: "Auto Insurance",
      expectedAmountCents: 14200,
      expectedDayOfMonth: 2,
    },
    {
      id: 4,
      name: "Auto loan (Ally)",
      bucket: "Auto Loan",
      expectedAmountCents: 38666,
      expectedDayOfMonth: 15,
    },
  ];

  const sinkingFunds = [
    {
      id: 1,
      name: "Home maintenance reserve",
      bucket: "Home Maintenance",
      monthlyReserveCents: 20000,
    },
    {
      id: 2,
      name: "Auto insurance sinking",
      bucket: "Auto Insurance",
      monthlyReserveCents: 14200,
    },
  ];

  const overrides = [];
  let overrideId = 1;
  for (const master of masters) {
    if (master.merchantRaw.includes("PEDS URGENT")) {
      overrides.push({
        id: overrideId++,
        masterTransactionId: master.id,
        bucket: "Medical",
        kind: "expense" as const,
        merchantDisplay: null,
        oneOff: true,
        spendClass: null,
        notes: null,
        excluded: false,
        updatedAt: importedAt,
      });
    }
    if (
      master.merchantRaw.includes("HOME DEPOT") &&
      master.amountUsdCents < -50000
    ) {
      overrides.push({
        id: overrideId++,
        masterTransactionId: master.id,
        bucket: "Home Maintenance",
        kind: "expense" as const,
        merchantDisplay: null,
        oneOff: true,
        spendClass: null,
        notes: null,
        excluded: false,
        updatedAt: importedAt,
      });
    }
  }

  const accountRows = LEGACY_DEFAULT_ACCOUNTS.map((row, index) => ({
    id: index + 1,
    name: row.name,
    type: row.type,
  }));

  return {
    accounts: accountRows,
    masters,
    overrides,
    splits: [],
    rules,
    settings: { id: 1, monthlyNetCashTargetCents: 50000 },
    categoryLimits,
    recurringBills,
    sinkingFunds,
    loans: [
      {
        id: 1,
        name: "Family SUV",
        lender: "Ally Financial",
        originalPrincipalCents: 2245000,
        currentBalanceCents: 1875000,
        annualRateBps: 599,
        monthlyPaymentCents: 38666,
        termMonths: 60,
        originationDate: "2023-06-15",
        interestPaidPriorCents: 412000,
        paymentBucket: "Auto Loan",
        recurringBillId: 4,
        notes: "Seeded example — balances are illustrative.",
        createdAt: importedAt,
        updatedAt: importedAt,
      },
    ],
    dismissals: [],
    refundNetLinks: [],
  };
}
