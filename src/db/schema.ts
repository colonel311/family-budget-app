import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const masterTransactions = sqliteTable(
  "master_transactions",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    account: text("account").notNull(),
    merchantRaw: text("merchant_raw").notNull(),
    descriptionRaw: text("description_raw").notNull(),
    amountUsdCents: integer("amount_usd_cents").notNull(),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    importedAt: text("imported_at").notNull(),
  },
  (t) => [
    uniqueIndex("master_source_uid").on(t.source, t.sourceId),
    index("master_date_idx").on(t.date),
    index("master_account_idx").on(t.account),
  ]
);

export const SPEND_CLASSES = ["fixed", "variable"] as const;
export type SpendClass = (typeof SPEND_CLASSES)[number];

export const transactionOverrides = sqliteTable(
  "transaction_overrides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    masterTransactionId: text("master_transaction_id")
      .notNull()
      .references(() => masterTransactions.id),
    bucket: text("bucket"),
    kind: text("kind", {
      enum: ["expense", "income", "transfer", "cc_payment", "refund_offset"],
    }),
    merchantDisplay: text("merchant_display"),
    oneOff: integer("one_off", { mode: "boolean" }).notNull().default(false),
    spendClass: text("spend_class", { enum: SPEND_CLASSES }),
    notes: text("notes"),
    excluded: integer("excluded", { mode: "boolean" }).notNull().default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("override_master_uid").on(t.masterTransactionId),
  ]
);

export const transactionSplits = sqliteTable(
  "transaction_splits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    masterTransactionId: text("master_transaction_id")
      .notNull()
      .references(() => masterTransactions.id),
    bucket: text("bucket").notNull(),
    kind: text("kind", {
      enum: ["expense", "income", "transfer", "cc_payment", "refund_offset"],
    }).notNull(),
    amountUsdCents: integer("amount_usd_cents").notNull(),
    notes: text("notes"),
  },
  (t) => [index("split_master_idx").on(t.masterTransactionId)]
);

export const categorizationRules = sqliteTable("categorization_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pattern: text("pattern").notNull(),
  matchField: text("match_field", { enum: ["merchant", "description"] })
    .notNull()
    .default("merchant"),
  bucket: text("bucket").notNull(),
  kind: text("kind", {
    enum: ["expense", "income", "transfer", "cc_payment", "refund_offset"],
  }).notNull(),
  priority: integer("priority").notNull().default(100),
});

export const ACCOUNT_TYPES = ["checking", "card", "savings"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const accounts = sqliteTable(
  "accounts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    type: text("type", { enum: ACCOUNT_TYPES }).notNull(),
  },
  (t) => [uniqueIndex("accounts_name_uid").on(t.name)]
);

export const budgetSettings = sqliteTable("budget_settings", {
  id: integer("id").primaryKey(),
  monthlyNetCashTargetCents: integer("monthly_net_cash_target_cents").notNull(),
});

export const categoryLimits = sqliteTable("category_limits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bucket: text("bucket").notNull().unique(),
  monthlyLimitCents: integer("monthly_limit_cents").notNull(),
  spendClass: text("spend_class", { enum: SPEND_CLASSES })
    .notNull()
    .default("variable"),
});

export const recurringBills = sqliteTable("recurring_bills", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  bucket: text("bucket").notNull(),
  expectedAmountCents: integer("expected_amount_cents").notNull(),
  expectedDayOfMonth: integer("expected_day_of_month").notNull(),
});

export const sinkingFunds = sqliteTable("sinking_funds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  bucket: text("bucket").notNull(),
  monthlyReserveCents: integer("monthly_reserve_cents").notNull(),
});

/** User dismissed commitment proposals — keyed by bucket|token (see buildProposalKey). */
export const classificationDismissals = sqliteTable(
  "classification_dismissals",
  {
    proposalKey: text("proposal_key").primaryKey(),
    dismissedAt: text("dismissed_at").notNull(),
  }
);

/** User-confirmed refund ↔ purchase links for category spend netting. */
export const refundNetLinks = sqliteTable(
  "refund_net_links",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    refundMasterId: text("refund_master_id")
      .notNull()
      .references(() => masterTransactions.id),
    purchaseMasterId: text("purchase_master_id")
      .notNull()
      .references(() => masterTransactions.id),
    confirmedAt: text("confirmed_at").notNull(),
  },
  (t) => [
    uniqueIndex("refund_net_refund_uid").on(t.refundMasterId),
    uniqueIndex("refund_net_purchase_uid").on(t.purchaseMasterId),
    index("refund_net_purchase_idx").on(t.purchaseMasterId),
  ]
);

export const loans = sqliteTable("loans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  lender: text("lender"),
  originalPrincipalCents: integer("original_principal_cents").notNull(),
  currentBalanceCents: integer("current_balance_cents").notNull(),
  annualRateBps: integer("annual_rate_bps").notNull(),
  monthlyPaymentCents: integer("monthly_payment_cents").notNull(),
  termMonths: integer("term_months").notNull(),
  originationDate: text("origination_date").notNull(),
  interestPaidPriorCents: integer("interest_paid_prior_cents")
    .notNull()
    .default(0),
  paymentBucket: text("payment_bucket").notNull(),
  recurringBillId: integer("recurring_bill_id").references(
    () => recurringBills.id
  ),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type TransactionKind =
  | "expense"
  | "income"
  | "transfer"
  | "cc_payment"
  | "refund_offset";
