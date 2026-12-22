/** APR stored as basis points: 650 = 6.50% */

export function monthlyRateFromBps(annualRateBps: number): number {
  return annualRateBps / 10_000 / 12;
}

export type PaymentEvent = {
  date: string;
  amountCents: number;
};

export type RemainingSchedule = {
  monthsRemaining: number;
  remainingInterestCents: number;
  payoffDate: string | null;
};

/** Sum of interest over full amortization from original principal. */
export function lifetimeInterestCents(
  principalCents: number,
  annualRateBps: number,
  monthlyPaymentCents: number,
  termMonths: number
): number {
  const monthlyRate = monthlyRateFromBps(annualRateBps);
  let balance = principalCents;
  let totalInterest = 0;

  for (let i = 0; i < termMonths && balance > 0; i++) {
    const interest = Math.round(balance * monthlyRate);
    if (monthlyPaymentCents <= interest && balance > 0) {
      return NaN;
    }
    const principal = Math.min(
      monthlyPaymentCents - interest,
      balance
    );
    totalInterest += interest;
    balance -= principal;
  }
  return totalInterest;
}

/** Project forward from current balance with fixed monthly payment. */
export function remainingIfContinue(
  currentBalanceCents: number,
  annualRateBps: number,
  monthlyPaymentCents: number,
  asOfDate: string
): RemainingSchedule {
  const monthlyRate = monthlyRateFromBps(annualRateBps);
  let balance = currentBalanceCents;
  let remainingInterest = 0;
  let months = 0;
  const maxMonths = 12 * 40;

  while (balance > 0 && months < maxMonths) {
    const interest = Math.round(balance * monthlyRate);
    if (monthlyPaymentCents <= interest) {
      return {
        monthsRemaining: Infinity,
        remainingInterestCents: NaN,
        payoffDate: null,
      };
    }
    const principal = Math.min(monthlyPaymentCents - interest, balance);
    remainingInterest += interest;
    balance -= principal;
    months += 1;
  }

  const payoffDate =
    months > 0 && months < maxMonths ? addMonths(asOfDate, months) : null;

  return {
    monthsRemaining: months,
    remainingInterestCents: remainingInterest,
    payoffDate,
  };
}

export function addMonths(isoDate: string, count: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1 + count, d);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Allocate payment amounts to interest/principal in chronological order. */
export function interestFromPaymentHistory(
  startingPrincipalCents: number,
  annualRateBps: number,
  payments: PaymentEvent[]
): {
  interestCents: number;
  principalCents: number;
  endingBalanceCents: number;
} {
  const monthlyRate = monthlyRateFromBps(annualRateBps);
  let balance = startingPrincipalCents;
  let interestTotal = 0;
  let principalTotal = 0;

  const sorted = [...payments].sort((a, b) => a.date.localeCompare(b.date));

  for (const p of sorted) {
    const payment = Math.abs(p.amountCents);
    if (payment <= 0) continue;
    const interest = Math.min(Math.round(balance * monthlyRate), payment);
    const principal = Math.min(payment - interest, balance);
    interestTotal += interest;
    principalTotal += principal;
    balance -= principal;
    if (balance < 0) balance = 0;
  }

  return {
    interestCents: interestTotal,
    principalCents: principalTotal,
    endingBalanceCents: balance,
  };
}

export function interestInYear(
  startingPrincipalCents: number,
  annualRateBps: number,
  payments: PaymentEvent[],
  year: number
): number {
  const before = payments.filter((p) => p.date < `${year}-01-01`);
  const inYear = payments.filter((p) => p.date.startsWith(String(year)));
  if (inYear.length === 0) return 0;

  const thruYear = interestFromPaymentHistory(startingPrincipalCents, annualRateBps, [
    ...before,
    ...inYear,
  ]);
  const thruBefore = interestFromPaymentHistory(
    startingPrincipalCents,
    annualRateBps,
    before
  );

  return thruYear.interestCents - thruBefore.interestCents;
}