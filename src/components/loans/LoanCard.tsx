"use client";

import Link from "next/link";
import { formatUsd } from "@/lib/money";
import { HealthBadge } from "@/components/HealthBadge";
import type { LoanSnapshot } from "@/lib/loans";

function formatApr(bps: number): string {
  return (bps / 100).toFixed(2);
}

export function LoanCard({
  loan,
  onRefreshBalance,
}: {
  loan: LoanSnapshot;
  onRefreshBalance: () => void;
}) {
  const drift = Math.abs(loan.balanceDriftCents);
  const driftRed = drift > 5000;

  return (
    <article className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{loan.name}</h3>
          {loan.lender && (
            <p className="text-sm text-ink-muted">{loan.lender}</p>
          )}
        </div>
        <HealthBadge
          health={driftRed ? "red" : "green"}
          label={driftRed ? "Balance check" : "Tracking"}
        />
      </div>

      <p className="mt-3 text-2xl font-semibold">
        {formatUsd(loan.currentBalanceCents)}{" "}
        <span className="text-sm font-normal text-ink-muted">balance</span>
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        {formatApr(loan.annualRateBps)}% APR ·{" "}
        {formatUsd(loan.monthlyPaymentCents)}/mo · bucket{" "}
        <span className="font-medium text-ink">{loan.paymentBucket}</span>
        {loan.recurringBillName && <> · bill: {loan.recurringBillName}</>}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <Stat
          label="Interest paid (to date)"
          value={formatUsd(loan.interestPaidToDateCents)}
        />
        <Stat
          label="Interest paid (YTD)"
          value={formatUsd(loan.interestPaidYtdCents)}
        />
        <Stat
          label="Lifetime interest (est.)"
          value={formatUsd(loan.lifetimeInterestCents)}
        />
        <Stat
          label="Remaining interest if you continue"
          value={formatUsd(loan.remainingInterestIfContinueCents)}
        />
        <Stat
          label="Interest saved if paid off today"
          value={formatUsd(loan.interestSavingsPayoffTodayCents)}
        />
        <Stat
          label="Projected payoff"
          value={loan.projectedPayoffDate ?? "—"}
        />
      </dl>

      <p className="mt-3 text-xs text-ink-muted">
        {loan.paymentsMatched} payment(s) matched in ledger.
        {driftRed && (
          <>
            {" "}
            Modeled balance {formatUsd(loan.modeledEndingBalanceCents)} differs
            by {formatUsd(loan.balanceDriftCents)}.
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={`/import?tab=loans&edit=${loan.id}`}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        >
          Edit setup
        </Link>
        {driftRed && (
          <button
            type="button"
            onClick={onRefreshBalance}
            className="rounded-lg bg-surface px-3 py-1.5 text-sm"
          >
            Use modeled balance
          </button>
        )}
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}