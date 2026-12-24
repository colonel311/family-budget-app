"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/money";
import { Button, Card, ErrorState, LoadingState } from "@/components/ui";
import { apiFetch } from "@/lib/api-fetch";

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
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/classification/proposals?minConfidence=${minConfidence}`,
      );
      if (!res.ok) {
        throw new Error("Could not load commitment suggestions.");
      }
      const data = await res.json();
      setProposals(data.proposals ?? []);
    } catch (err) {
      setProposals([]);
      setError(
        err instanceof Error
          ? err.message
          : "Could not load commitment suggestions.",
      );
    } finally {
      setLoading(false);
    }
  }, [minConfidence]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (proposalKey: string, action: "accept" | "dismiss") => {
    setBusyKey(proposalKey);
    await apiFetch("/api/classification/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, proposalKey }),
    });
    await load();
    setBusyKey(null);
  };

  if (loading) {
    return compact ? null : (
      <LoadingState label="Loading commitment suggestions…" />
    );
  }

  if (error) {
    return compact ? null : (
      <ErrorState
        title="Could not load suggestions"
        message={error}
        onRetry={() => void load()}
      />
    );
  }

  if (!proposals.length) return null;

  return (
    <Card
      as="section"
      variant={compact ? "compact" : "page"}
      className={compact ? "border-warning/20 bg-warning-bg" : undefined}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Committed spend — link a bill</h2>
        <p className="text-xs text-ink-muted">
          These buckets are must-fund commitments, not discretionary habits. Add
          a recurring bill so due dates match your budget.
        </p>
      </div>
      <ul className={`${compact ? "mt-3" : "mt-4"} space-y-3`}>
        {proposals.map((p) => (
          <li key={p.proposalKey}>
            <Card variant="compact" className="text-sm">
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
                  <p className="mt-1 tabular-nums text-ink-muted">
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
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyKey === p.proposalKey}
                    onClick={() => void act(p.proposalKey, "dismiss")}
                  >
                    Dismiss
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyKey === p.proposalKey}
                    onClick={() => void act(p.proposalKey, "accept")}
                  >
                    Add recurring bill
                  </Button>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </Card>
  );
}
