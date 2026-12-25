import type { AccountType, SpendClass, TransactionKind } from "@/db/schema";

export type MasterTransactionRow = {
  id: string;
  date: string;
  account: string;
  merchantRaw: string;
  descriptionRaw: string;
  amountUsdCents: number;
  source: string;
  sourceId: string;
  importedAt: string;
};

export type TransactionOverrideRow = {
  id: number;
  masterTransactionId: string;
  bucket: string | null;
  kind: TransactionKind | null;
  merchantDisplay: string | null;
  oneOff: boolean;
  spendClass: SpendClass | null;
  notes: string | null;
  excluded: boolean;
  updatedAt: string;
};

export type TransactionSplitRow = {
  id: number;
  masterTransactionId: string;
  bucket: string;
  kind: TransactionKind;
  amountUsdCents: number;
  notes: string | null;
};

export type CategorizationRuleRow = {
  id: number;
  pattern: string;
  matchField: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority: number;
};

export type BudgetSettingsRow = {
  id: number;
  monthlyNetCashTargetCents: number;
};

export type CategoryLimitRow = {
  id: number;
  bucket: string;
  monthlyLimitCents: number;
  spendClass: SpendClass;
};

export type RecurringBillRow = {
  id: number;
  name: string;
  bucket: string;
  expectedAmountCents: number;
  expectedDayOfMonth: number;
};

export type SinkingFundRow = {
  id: number;
  name: string;
  bucket: string;
  monthlyReserveCents: number;
};

export type ClassificationDismissalRow = {
  proposalKey: string;
  dismissedAt: string;
};

export type RefundNetLinkRow = {
  id: number;
  refundMasterId: string;
  purchaseMasterId: string;
  confirmedAt: string;
};

export type AccountTableRow = {
  id: number;
  name: string;
  type: AccountType;
};

export type LoanTableRow = {
  id: number;
  name: string;
  lender: string | null;
  originalPrincipalCents: number;
  currentBalanceCents: number;
  annualRateBps: number;
  monthlyPaymentCents: number;
  termMonths: number;
  originationDate: string;
  interestPaidPriorCents: number;
  paymentBucket: string;
  recurringBillId: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BudgetTables = {
  accounts: AccountTableRow[];
  masters: MasterTransactionRow[];
  overrides: TransactionOverrideRow[];
  splits: TransactionSplitRow[];
  rules: CategorizationRuleRow[];
  settings: BudgetSettingsRow | null;
  categoryLimits: CategoryLimitRow[];
  recurringBills: RecurringBillRow[];
  sinkingFunds: SinkingFundRow[];
  loans: LoanTableRow[];
  dismissals: ClassificationDismissalRow[];
  refundNetLinks: RefundNetLinkRow[];
};

export function cloneBudgetTables(tables: BudgetTables): BudgetTables {
  return structuredClone(tables);
}

export function nextNumericId(rows: { id: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}
