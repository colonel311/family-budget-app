import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loans, recurringBills } from "@/db/schema";
import { getEffectiveLedger, type EffectiveLine } from "@/lib/ledger";
import {
  interestFromPaymentHistory,
  interestInYear,
  lifetimeInterestCents,
  remainingIfContinue,
} from "@/lib/amortization";
import { referenceAsOfDate } from "@/lib/reference-date";

export type LoanInput = {
  name: string;
  lender?: string | null;
  originalPrincipalCents: number;
  currentBalanceCents: number;
  annualRateBps: number;
  monthlyPaymentCents: number;
  termMonths: number;
  originationDate: string;
  interestPaidPriorCents: number;
  paymentBucket: string;
  recurringBillId?: number | null;
  notes?: string | null;
};

export type LoanRow = typeof loans.$inferSelect;

export function listLoans(): LoanRow[] {
  return getDb().select().from(loans).all();
}

export function getLoan(id: number): LoanRow | undefined {
  return getDb().select().from(loans).where(eq(loans.id, id)).get();
}

export function createLoan(input: LoanInput): LoanRow {
  const db = getDb();
  const now = new Date().toISOString();
  syncRecurringBillBucket(input);
  const result = db
    .insert(loans)
    .values({
      name: input.name,
      lender: input.lender ?? null,
      originalPrincipalCents: input.originalPrincipalCents,
      currentBalanceCents: input.currentBalanceCents,
      annualRateBps: input.annualRateBps,
      monthlyPaymentCents: input.monthlyPaymentCents,
      termMonths: input.termMonths,
      originationDate: input.originationDate,
      interestPaidPriorCents: input.interestPaidPriorCents,
      paymentBucket: input.paymentBucket,
      recurringBillId: input.recurringBillId ?? null,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const id = Number(result.lastInsertRowid);
  return getLoan(id)!;
}

export function updateLoan(id: number, input: Partial<LoanInput>): LoanRow {
  const existing = getLoan(id);
  if (!existing) throw new Error("Loan not found");
  const merged: LoanInput = {
    name: input.name ?? existing.name,
    lender: input.lender !== undefined ? input.lender : existing.lender,
    originalPrincipalCents:
      input.originalPrincipalCents ?? existing.originalPrincipalCents,
    currentBalanceCents:
      input.currentBalanceCents ?? existing.currentBalanceCents,
    annualRateBps: input.annualRateBps ?? existing.annualRateBps,
    monthlyPaymentCents:
      input.monthlyPaymentCents ?? existing.monthlyPaymentCents,
    termMonths: input.termMonths ?? existing.termMonths,
    originationDate: input.originationDate ?? existing.originationDate,
    interestPaidPriorCents:
      input.interestPaidPriorCents ?? existing.interestPaidPriorCents,
    paymentBucket: input.paymentBucket ?? existing.paymentBucket,
    recurringBillId:
      input.recurringBillId !== undefined
        ? input.recurringBillId
        : existing.recurringBillId,
    notes: input.notes !== undefined ? input.notes : existing.notes,
  };
  syncRecurringBillBucket(merged);

  const now = new Date().toISOString();
  getDb()
    .update(loans)
    .set({
      name: merged.name,
      lender: merged.lender ?? null,
      originalPrincipalCents: merged.originalPrincipalCents,
      currentBalanceCents: merged.currentBalanceCents,
      annualRateBps: merged.annualRateBps,
      monthlyPaymentCents: merged.monthlyPaymentCents,
      termMonths: merged.termMonths,
      originationDate: merged.originationDate,
      interestPaidPriorCents: merged.interestPaidPriorCents,
      paymentBucket: merged.paymentBucket,
      recurringBillId: merged.recurringBillId ?? null,
      notes: merged.notes ?? null,
      updatedAt: now,
    })
    .where(eq(loans.id, id))
    .run();
  return getLoan(id)!;
}

export function deleteLoan(id: number) {
  getDb().delete(loans).where(eq(loans.id, id)).run();
}

function syncRecurringBillBucket(input: LoanInput) {
  if (!input.recurringBillId) return;
  const bill = getDb()
    .select()
    .from(recurringBills)
    .where(eq(recurringBills.id, input.recurringBillId))
    .get();
  if (bill && bill.bucket !== input.paymentBucket) {
    getDb()
      .update(recurringBills)
      .set({
        name: bill.name,
        bucket: input.paymentBucket,
        expectedAmountCents: input.monthlyPaymentCents,
        expectedDayOfMonth: bill.expectedDayOfMonth,
      })
      .where(eq(recurringBills.id, bill.id))
      .run();
  }
}

export function loanPaymentsFromLedger(
  bucket: string,
  lines?: EffectiveLine[]
): { date: string; amountCents: number }[] {
  const ledger = lines ?? getEffectiveLedger();
  return ledger
    .filter(
      (l) =>
        l.bucket === bucket &&
        !l.excluded &&
        l.kind === "expense" &&
        l.amountUsdCents < 0
    )
    .map((l) => ({ date: l.date, amountCents: l.amountUsdCents }));
}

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

export function buildLoanSnapshot(
  loan: LoanRow,
  asOf: string = referenceAsOfDate()
): LoanSnapshot {
  const payments = loanPaymentsFromLedger(loan.paymentBucket);
  const alloc = interestFromPaymentHistory(
    loan.originalPrincipalCents,
    loan.annualRateBps,
    payments
  );

  const year = Number(asOf.slice(0, 4));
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
    asOf
  );

  let recurringBillName: string | null = null;
  if (loan.recurringBillId) {
    const bill = getDb()
      .select()
      .from(recurringBills)
      .where(eq(recurringBills.id, loan.recurringBillId))
      .get();
    recurringBillName = bill?.name ?? null;
  }

  const interestFromLedger = alloc.interestCents;
  const interestPaidToDate =
    loan.interestPaidPriorCents + interestFromLedger;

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
    balanceDriftCents:
      loan.currentBalanceCents - alloc.endingBalanceCents,
    notes: loan.notes,
  };
}

export function buildAllLoanSnapshots(asOf?: string): LoanSnapshot[] {
  return listLoans().map((l) => buildLoanSnapshot(l, asOf));
}