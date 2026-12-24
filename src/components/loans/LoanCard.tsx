"use client";

import Link from "next/link";
import { formatUsd } from "@/lib/money";
import { HealthBadge } from "@/components/HealthBadge";
import { Button, Card } from "@/components/ui";
import type { LoanSnapshot } from "@/lib/loans";

function formatApr(bps: number): string {
  return (bps / 100).toFixed(2);
}

const secondaryLinkClassName =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]";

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
    <Card as="section" variant="page">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">{loan.name}</h2>
          {loan.lender && (
            <p className="text-sm text-ink-muted">{loan.lender}</p>
          )}
        </div>
        <HealthBadge
          health={driftRed ? "red" : "green"}
          label={driftRed ? "Balance check" : "Tracking"}
        />
      </div>

      <p className="mt-3 text-[28px] font-semibold leading-9 tabular-nums text-ink">
        {formatUsd(loan.currentBalanceCents)}{" "}
        <span className="text-sm font-normal text-ink-muted">balance</span>
      </p>
      <p className="mt-1 text-sm tabular-nums text-ink-muted">
        {formatApr(loan.annualRateBps)}% APR ·{" "}
        {formatUsd(loan.monthlyPaymentCents)}/mo · bucket{" "}
        <span className="font-medium text-ink">{loan.paymentBucket}</span>
        {loan.recurringBillName && <> · bill: {loan.recurringBillName}</>}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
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

      <p className="mt-3 text-xs tabular-nums text-ink-muted">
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
          className={secondaryLinkClassName}
        >
          Edit setup
        </Link>
        {driftRed && (
          <Button type="button" variant="secondary" size="sm" onClick={onRefreshBalance}>
            Use modeled balance
          </Button>
        )}
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}
