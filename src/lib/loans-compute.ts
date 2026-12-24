import type { BudgetTables, LoanTableRow } from "@/lib/budget-tables";
import { getEffectiveLedgerFromTables, type EffectiveLine } from "@/lib/ledger-compute";
import {
  interestFromPaymentHistory,
  interestInYear,
  lifetimeInterestCents,
  remainingIfContinue,
} from "@/lib/amortization";
import {
  referenceAsOfDateFromMax,
  maxDateFromRows,
} from "@/lib/reference-date-compute";

export type LoanSnapshot = {
  id: number;
  name: string;
  lender: string | null;
  originalPrincipalCents: number;
  paymentBucket: string;
  recurringBillId: number | null;
  recurringBillName: string | null;
  currentBalanceCents: number;
  monthlyPaymentCents: number;
  annualRateBps: number;
  originationDate: string;
  termMonths: number;
  interestPaidPriorCents: number;
  interestFromLedgerCents: number;
  interestPaidToDateCents: number;
  interestPaidYtdCents: number;
  lifetimeInterestCents: number;
  remainingInterestIfContinueCents: number;
  interestSavingsPayoffTodayCents: number;
  projectedPayoffDate: string | null;
  paymentsMatched: number;
  modeledEndingBalanceCents: number;
  balanceDriftCents: number;
  notes: string | null;
};

export function loanPaymentsFromLedger(
  bucket: string,
  lines: EffectiveLine[]
): { date: string; amountCents: number }[] {
  return lines
    .filter(
      (l) =>
        l.bucket === bucket &&
        !l.excluded &&
        l.kind === "expense" &&
        l.amountUsdCents < 0
    )
    .map((l) => ({ date: l.date, amountCents: l.amountUsdCents }));
}

export function buildLoanSnapshotFromTables(
  tables: BudgetTables,
  loan: LoanTableRow,
  asOf?: string
): LoanSnapshot {
  const resolvedAsOf =
    asOf ??
    referenceAsOfDateFromMax(maxDateFromRows(tables.masters.map((m) => m.date)));
  const lines = getEffectiveLedgerFromTables(tables);
  const payments = loanPaymentsFromLedger(loan.paymentBucket, lines);
  const alloc = interestFromPaymentHistory(
    loan.originalPrincipalCents,
    loan.annualRateBps,
    payments
  );

  const year = Number(resolvedAsOf.slice(0, 4));
  const ytd = interestInYear(
    loan.originalPrincipalCents,
    loan.annualRateBps,
    payments,
    year
  );

  const lifetime = lifetimeInterestCents(
    loan.originalPrincipalCents,
    loan.annualRateBps,
    loan.monthlyPaymentCents,
    loan.termMonths
  );

  const remaining = remainingIfContinue(
    loan.currentBalanceCents,
    loan.annualRateBps,
    loan.monthlyPaymentCents,
    resolvedAsOf
  );

  let recurringBillName: string | null = null;
  if (loan.recurringBillId) {
    const bill = tables.recurringBills.find((b) => b.id === loan.recurringBillId);
    recurringBillName = bill?.name ?? null;
  }

  const interestFromLedger = alloc.interestCents;
  const interestPaidToDate = loan.interestPaidPriorCents + interestFromLedger;

  return {
    id: loan.id,
    name: loan.name,
    lender: loan.lender,
    originalPrincipalCents: loan.originalPrincipalCents,
    paymentBucket: loan.paymentBucket,
    recurringBillId: loan.recurringBillId,
    recurringBillName,
    currentBalanceCents: loan.currentBalanceCents,
    monthlyPaymentCents: loan.monthlyPaymentCents,
    annualRateBps: loan.annualRateBps,
    originationDate: loan.originationDate,
    termMonths: loan.termMonths,
    interestPaidPriorCents: loan.interestPaidPriorCents,
    interestFromLedgerCents: interestFromLedger,
    interestPaidToDateCents: interestPaidToDate,
    interestPaidYtdCents: ytd,
    lifetimeInterestCents: lifetime,
    remainingInterestIfContinueCents: remaining.remainingInterestCents,
    interestSavingsPayoffTodayCents: remaining.remainingInterestCents,
    projectedPayoffDate: remaining.payoffDate,
    paymentsMatched: payments.length,
    modeledEndingBalanceCents: alloc.endingBalanceCents,
    balanceDriftCents: loan.currentBalanceCents - alloc.endingBalanceCents,
    notes: loan.notes,
  };
}

export function buildAllLoanSnapshotsFromTables(
  tables: BudgetTables,
  asOf?: string
): LoanSnapshot[] {
  return tables.loans.map((loan) =>
    buildLoanSnapshotFromTables(tables, loan, asOf)
  );
}
