"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/money";

export type FixedExpenseProposalDto = {
  proposalKey: string;
  kind: "missing_recurring_bill";
  merchant: string;
  bucket: string;
  suggestedSpendClass: "fixed";
  confidence: number;
  reasons: string[];
  typicalAmountCents: number;
  typicalDayOfMonth?: number;
  monthsSeen: string[];
};

type Props = {
  minConfidence?: number;
  compact?: boolean;
};

export function SuggestedFixedExpensesPanel({
  minConfidence = 0.5,
  compact = false,
}: Props) {
  const [proposals, setProposals] = useState<FixedExpenseProposalDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(
      `/api/classification/proposals?minConfidence=${minConfidence}`
    );
    if (res.ok) {
      const data = await res.json();
      setProposals(data.proposals ?? []);
    } else {
      setProposals([]);
    }
    setLoading(false);
  }, [minConfidence]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (proposalKey: string, action: "accept" | "dismiss") => {
    setBusyKey(proposalKey);
    await fetch("/api/classification/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, proposalKey }),
    });
    await load();
    setBusyKey(null);
  };

  if (loading) {
    return compact ? null : (
      <p className="text-sm text-ink-muted">Loading commitment suggestions…</p>
    );
  }

  if (!proposals.length) return null;

  return (
    <section
      className={
        compact
          ? "rounded-2xl bg-amber-50/80 p-4 ring-1 ring-amber-200/80"
          : "rounded-2xl bg-white p-6 ring-1 ring-slate-200"
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">Committed spend — link a bill</h3>
        <p className="text-xs text-ink-muted">
          These buckets are must-fund commitments, not discretionary habits.
          Add a recurring bill so due dates match your budget.
        </p>
      </div>
      <ul className={`${compact ? "mt-3" : "mt-4"} space-y-3`}>
        {proposals.map((p) => (
          <li
            key={p.proposalKey}
            className="rounded-xl border border-slate-100 bg-white px-4 py-3 text-sm shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">
                  {p.bucket}
                  {p.merchant && p.merchant !== p.bucket && (
                    <span className="font-normal text-ink-muted">
                      {" "}
                      · typical charge {p.merchant}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-ink-muted">
                  ~{formatUsd(-p.typicalAmountCents)}
                  {p.typicalDayOfMonth != null &&
                    ` · around day ${p.typicalDayOfMonth}`}
                </p>
                {!compact && (
                  <ul className="mt-2 list-inside list-disc text-xs text-ink-muted">
                    {p.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={busyKey === p.proposalKey}
                  onClick={() => void act(p.proposalKey, "dismiss")}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-slate-50"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  disabled={busyKey === p.proposalKey}
                  onClick={() => void act(p.proposalKey, "accept")}
                  className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-white"
                >
                  Add recurring bill
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}