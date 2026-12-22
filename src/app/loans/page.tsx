"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoanCard } from "@/components/loans/LoanCard";
import type { LoanSnapshot } from "@/lib/loans";

export default function LoansPage() {
  const [loans, setLoans] = useState<LoanSnapshot[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/loans");
    const data = await res.json();
    setLoans(data.loans ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Loan tracking</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Balances, interest to date, and payoff scenarios — fed by your loan
            setup and matching payment transactions.
          </p>
        </div>
        <Link
          href="/import?tab=loans"
          className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
        >
          Add loan
        </Link>
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        {loans.map((loan) => (
          <LoanCard
            key={loan.id}
            loan={loan}
            onRefreshBalance={async () => {
              await fetch(`/api/loans/${loan.id}`, {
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
        {loans.length === 0 && (
          <div className="rounded-xl bg-white p-6 ring-1 ring-slate-200 md:col-span-2">
            <p className="text-sm text-ink-muted">
              No loans tracked yet.{" "}
              <Link href="/import?tab=loans" className="font-medium underline">
                Add a loan
              </Link>{" "}
              to get started.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}