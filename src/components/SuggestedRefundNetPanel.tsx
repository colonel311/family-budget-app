"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/money";
import { Button, Card, ErrorState, LoadingState } from "@/components/ui";
import { apiFetch } from "@/lib/api-fetch";

export type RefundNetProposalDto = {
  proposalKey: string;
  refundMasterId: string;
  purchaseMasterId: string;
  refundDate: string;
  purchaseDate: string;
  refundMerchant: string;
  purchaseMerchant: string;
  purchaseBucket: string;
  refundAmountCents: number;
  purchaseAmountCents: number;
  confidence: number;
  reasons: string[];
};

type Props = {
  minConfidence?: number;
  compact?: boolean;
};

export function SuggestedRefundNetPanel({
  minConfidence = 0.55,
  compact = false,
}: Props) {
  const [proposals, setProposals] = useState<RefundNetProposalDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/refund-net/proposals?minConfidence=${minConfidence}`,
      );
      if (!res.ok) {
        throw new Error("Could not load refund match suggestions.");
      }
      const data = await res.json();
      setProposals(data.proposals ?? []);
    } catch (err) {
      setProposals([]);
      setError(
        err instanceof Error
          ? err.message
          : "Could not load refund match suggestions.",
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
    await apiFetch("/api/refund-net/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, proposalKey }),
    });
    await load();
    setBusyKey(null);
  };

  if (loading) {
    return compact ? null : (
      <LoadingState label="Loading refund match suggestions…" />
    );
  }

  if (error) {
    return compact ? null : (
      <ErrorState
        title="Could not load refund suggestions"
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
        <h2 className="text-lg font-semibold">Refunds — net against spend</h2>
        <p className="text-xs text-ink-muted">
          Link a refund to its original purchase so category totals net correctly.
          Nothing is linked until you confirm.
        </p>
      </div>
      <ul className={`${compact ? "mt-3" : "mt-4"} space-y-3`}>
        {proposals.map((p) => (
          <li key={p.proposalKey}>
            <Card variant="compact" className="text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {formatUsd(p.refundAmountCents)} refund → {p.purchaseBucket}
                  </p>
                  <p className="mt-1 text-ink-muted">
                    {p.refundMerchant}
                    <span className="text-ink-faint">
                      {" "}
                      ({p.refundDate}) ↔ purchase {formatUsd(p.purchaseAmountCents)}{" "}
                      · {p.purchaseMerchant} ({p.purchaseDate})
                    </span>
                  </p>
                  <ul className="mt-2 list-inside list-disc text-xs text-ink-muted">
                    {p.reasons.slice(0, 4).map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs text-ink-faint">
                    Match score {(p.confidence * 100).toFixed(0)}%
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyKey === p.proposalKey}
                    onClick={() => void act(p.proposalKey, "dismiss")}
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    disabled={busyKey === p.proposalKey}
                    onClick={() => void act(p.proposalKey, "accept")}
                  >
                    Confirm link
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