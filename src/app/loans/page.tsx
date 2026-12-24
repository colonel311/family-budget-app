"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoanCard } from "@/components/loans/LoanCard";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatTile,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";
import type { LoanSnapshot } from "@/lib/loans";
import { apiFetch } from "@/lib/api-fetch";

const primaryLinkClassName =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-ink bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]";

export default function LoansPage() {
  const [loans, setLoans] = useState<LoanSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch("/api/loans");
      if (!res.ok) {
        throw new Error("Could not load loans.");
      }
      const data = await res.json();
      setLoans(data.loans ?? []);
    } catch (err) {
      setLoans([]);
      setError(err instanceof Error ? err.message : "Could not load loans.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalBalanceCents = loans.reduce(
    (sum, loan) => sum + loan.currentBalanceCents,
    0,
  );
  const totalPaymentCents = loans.reduce(
    (sum, loan) => sum + loan.monthlyPaymentCents,
    0,
  );
  const totalInterestYtdCents = loans.reduce(
    (sum, loan) => sum + loan.interestPaidYtdCents,
    0,
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Loan tracking"
        subtitle="Balances, interest to date, and payoff scenarios — fed by your loan setup and matching payment transactions."
        actions={
          <Link href="/import?tab=loans" className={primaryLinkClassName}>
            Add loan
          </Link>
        }
      />

      {loading ? (
        <LoadingState label="Loading loans…" />
      ) : error ? (
        <ErrorState
          title="Could not load loans"
          message={error}
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      ) : loans.length === 0 ? (
        <EmptyState
          title="No loans tracked yet"
          description="Add a loan to start tracking balances, interest, and payoff timing."
          action={
            <Link href="/import?tab=loans" className={primaryLinkClassName}>
              Add a loan
            </Link>
          }
        />
      ) : (
        <>
          <Card as="section" variant="page">
            <div className="grid gap-4 md:grid-cols-3">
              <Card variant="compact" className="bg-surface">
                <StatTile
                  label="Total remaining balance"
                  value={formatUsd(totalBalanceCents)}
                />
              </Card>
              <Card variant="compact" className="bg-surface">
                <StatTile
                  label="Monthly payments"
                  value={formatUsd(totalPaymentCents)}
                />
              </Card>
              <Card variant="compact" className="bg-surface">
                <StatTile
                  label="Interest paid YTD"
                  value={formatUsd(totalInterestYtdCents)}
                />
              </Card>
            </div>
          </Card>

          <section className="grid gap-4 md:grid-cols-2">
            {loans.map((loan) => (
              <LoanCard
                key={loan.id}
                loan={loan}
                onRefreshBalance={async () => {
                  await apiFetch(`/api/loans/${loan.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      currentBalanceCents: loan.modeledEndingBalanceCents,
                    }),
                  });
                  load();
                }}
              />
            ))}
          </section>
        </>
      )}
    </div>
  );
}
