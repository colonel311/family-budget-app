"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HealthBadge } from "@/components/HealthBadge";
import { ProgressRow } from "@/components/ProgressRow";
import { Drawer } from "@/components/Drawer";
import { MtdNeedsAttentionStrip } from "@/components/MtdNeedsAttentionStrip";
import { SuggestedFixedExpensesPanel } from "@/components/SuggestedFixedExpensesPanel";
import { SuggestedRefundNetPanel } from "@/components/SuggestedRefundNetPanel";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MonthSwitcher,
  PageHeader,
  StatTile,
} from "@/components/ui";
import type { MtdApiResponse } from "@/lib/mtd-api";
import { formatUsd } from "@/lib/money";
import {
  buildMtdSearchParams,
  parseMtdMonthFromSearch,
  shiftMtdMonth,
} from "@/lib/mtd-navigation";
import type { EffectiveLine } from "@/lib/ledger";
import { apiFetch } from "@/lib/api-fetch";

function MtdActualsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlMonth = useMemo(
    () =>
      parseMtdMonthFromSearch(
        searchParams.get("year"),
        searchParams.get("month")
      ),
    [searchParams]
  );
  const hasInvalidMonthParams =
    (searchParams.has("year") || searchParams.has("month")) && urlMonth == null;

  const [snap, setSnap] = useState<MtdApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerBucket, setDrawerBucket] = useState<string | null>(null);
  const [drawerLines, setDrawerLines] = useState<EffectiveLine[]>([]);

  const setSelectedMonth = useCallback(
    (year: number, month: number, replace = true) => {
      const params = buildMtdSearchParams(year, month);
      const href = `/?${params.toString()}`;
      if (replace) router.replace(href);
      else router.push(href);
    },
    [router]
  );

  const clearMonthParams = useCallback(() => {
    router.replace("/");
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (hasInvalidMonthParams) {
      setSnap(null);
      setError(
        "The month in the address bar is invalid. Use a month between 1 and 12."
      );
      setLoading(false);
      return;
    }
    try {
      const query = urlMonth
        ? buildMtdSearchParams(urlMonth.year, urlMonth.month).toString()
        : "";
      const res = await apiFetch(query ? `/api/mtd?${query}` : "/api/mtd");
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Could not load month-to-date actuals."
        );
      }
      setSnap(await res.json());
    } catch (err) {
      setSnap(null);
      setError(
        err instanceof Error
          ? err.message
          : "Could not load month-to-date actuals."
      );
    } finally {
      setLoading(false);
    }
  }, [hasInvalidMonthParams, urlMonth]);

  useEffect(() => {
    void load();
  }, [load]);

  const openBucket = async (bucket: string) => {
    if (!snap) return;
    const start = `${snap.year}-${String(snap.month).padStart(2, "0")}-01`;
    const res = await apiFetch(
      `/api/transactions?startDate=${start}&endDate=${snap.asOf}&bucket=${encodeURIComponent(bucket)}&limit=200`
    );
    const data = await res.json();
    setDrawerLines(data.transactions);
    setDrawerBucket(bucket);
  };

  const headerActions =
    snap && !loading ? (
      <div className="flex flex-wrap items-center justify-end gap-3">
        <MonthSwitcher
          selected={{ year: snap.year, month: snap.month }}
          navAnchor={snap.navAnchor}
          onPrevious={() => {
            const prev = shiftMtdMonth(snap.year, snap.month, -1);
            setSelectedMonth(prev.year, prev.month);
          }}
          onNext={() => {
            const next = shiftMtdMonth(snap.year, snap.month, 1);
            setSelectedMonth(next.year, next.month);
          }}
          onResetToReference={clearMonthParams}
        />
        <HealthBadge
          health={snap.overallHealth}
          label={
            snap.overallHealth === "green"
              ? "Looks steady"
              : "Something to review"
          }
        />
      </div>
    ) : null;

  if (loading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Month-to-date actuals" />
        <LoadingState label="Loading month-to-date view…" />
      </div>
    );
  }

  if (error || !snap) {
    return (
      <div className="space-y-8">
        <PageHeader title="Month-to-date actuals" actions={headerActions} />
        <ErrorState
          title="Could not load month-to-date actuals"
          message={error ?? "The month-to-date snapshot was unavailable."}
          onRetry={() =>
            hasInvalidMonthParams ? clearMonthParams() : void load()
          }
        />
      </div>
    );
  }

  const totalDrawer = drawerLines
    .filter((l) => !l.excluded && l.amountUsdCents < 0)
    .reduce((a, l) => a + Math.abs(l.amountUsdCents), 0);

  return (
    <>
      <div className="space-y-8">
        <PageHeader
          title="Month-to-date actuals"
          subtitle={`As of ${snap.asOf}`}
          actions={headerActions}
        />

        <MtdNeedsAttentionStrip items={snap.needsAttention} />

        <Card as="section" variant="page">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="Committed MTD"
                value={formatUsd(snap.fixedSpendMtdCents)}
                helper="Must-fund costs (bills, loans, contractual)"
              />
            </Card>
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="Discretionary MTD"
                value={formatUsd(snap.variableSpendMtdCents)}
                helper="Spend you can influence week to week"
              />
            </Card>
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="Projected month-end net cash"
                value={formatUsd(snap.projectedMonthEndCashCents)}
                helper={
                  <span className="tabular-nums">
                    Target {formatUsd(snap.monthlyNetCashTargetCents)} / mo
                  </span>
                }
                delta={<HealthBadge health={snap.cashHealth} />}
              />
            </Card>
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="Checking cash flow MTD"
                value={formatUsd(snap.mtdCashFlowCents)}
                helper="Accrual spend uses card & purchase timing; this lane tracks cash in and out of checking."
              />
            </Card>
          </div>
        </Card>

        <SuggestedFixedExpensesPanel minConfidence={0.55} compact />
        <SuggestedRefundNetPanel minConfidence={0.55} compact />

        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Committed category totals</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Month-to-date spend against expected committed amounts (bills and
              limits).
            </p>
          </div>
          {snap.fixedBuckets.length === 0 ? (
            <EmptyState
              title="No committed categories"
              description="Recurring bills and fixed limits will show MTD totals here."
            />
          ) : (
            <div className="grid gap-4">
              {snap.fixedBuckets.map((b) => (
                <ProgressRow
                  key={b.bucket}
                  label={b.bucket}
                  spentCents={b.spentCents}
                  limitCents={b.expectedCents}
                  pctUsed={b.pctUsed}
                  pctElapsed={100}
                  health={b.health}
                  showMonthPace={false}
                  onClick={() => openBucket(b.bucket)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">
              Discretionary spend buckets
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Variable limits — not committed obligations.
            </p>
          </div>
          {snap.variableBuckets.length === 0 ? (
            <EmptyState
              title="No discretionary buckets"
              description="Variable spend limits will show up here once they are configured."
            />
          ) : (
            <div className="grid gap-4">
              {snap.variableBuckets.map((b) => (
                <ProgressRow
                  key={b.bucket}
                  label={b.bucket}
                  spentCents={b.spentCents}
                  limitCents={b.limitCents}
                  pctUsed={b.pctUsed}
                  pctElapsed={b.pctElapsed}
                  health={b.health}
                  onClick={() => openBucket(b.bucket)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Recurring bills</h2>
            {snap.recurringBills.length === 0 ? (
              <EmptyState
                title="No recurring bills"
                description="Linked bills will appear here with due dates and paid status."
              />
            ) : (
              <ul className="space-y-2">
                {snap.recurringBills.map((bill) => (
                  <li key={bill.id}>
                    <Card
                      variant="compact"
                      className="flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-medium">{bill.name}</p>
                        <p className="text-sm tabular-nums text-ink-muted">
                          Due ~day {bill.expectedDayOfMonth} ·{" "}
                          {formatUsd(bill.expectedAmountCents)}
                        </p>
                      </div>
                      <HealthBadge
                        health={bill.status === "overdue" ? "red" : "green"}
                        label={
                          bill.status === "paid"
                            ? "Paid"
                            : bill.status === "overdue"
                              ? "Overdue"
                              : "Pending"
                        }
                      />
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Sinking funds</h2>
            {snap.sinkingFunds.length === 0 ? (
              <EmptyState
                title="No sinking funds"
                description="Reserve funds will appear here with year-to-date coverage."
              />
            ) : (
              <ul className="space-y-2">
                {snap.sinkingFunds.map((fund) => (
                  <li key={fund.id}>
                    <Card variant="compact">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{fund.name}</p>
                        <HealthBadge health={fund.health} />
                      </div>
                      <p className="text-sm tabular-nums text-ink-muted">
                        Reserved YTD {formatUsd(fund.reservedYtdCents)} · Cash
                        paid MTD {formatUsd(fund.cashPaidMtdCents)}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">One-offs this month</h2>
          {snap.oneOffs.length === 0 ? (
            <EmptyState
              title="No one-offs this month"
              description="Extraordinary items flagged as one-off will be listed here."
            />
          ) : (
            <Card variant="compact">
              <ul className="divide-y divide-slate-100">
                {snap.oneOffs.map((l) => (
                  <li
                    key={l.masterId}
                    className="flex justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <span>
                      {l.date} · {l.merchantDisplay} ({l.bucket})
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatUsd(l.amountUsdCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>

      <Drawer
        open={Boolean(drawerBucket)}
        onClose={() => setDrawerBucket(null)}
        title={drawerBucket ? `${drawerBucket} — MTD` : "Bucket detail"}
      >
        <p className="mb-4 text-sm tabular-nums text-ink-muted">
          Reconciled spend:{" "}
          <strong className="tabular-nums text-ink">
            {formatUsd(totalDrawer)}
          </strong>
        </p>
        {drawerLines.length === 0 ? (
          <EmptyState
            title="No transactions"
            description="This bucket has no month-to-date activity yet."
          />
        ) : (
          <ul className="space-y-2 text-sm">
            {drawerLines.map((l) => (
              <li
                key={`${l.masterId}-${l.splitId}`}
                className="flex justify-between gap-2 border-b border-slate-100 pb-2"
              >
                <span className="flex flex-wrap items-center gap-2">
                  {l.date} · {l.merchantDisplay}
                  {l.hasOverride && <Badge variant="warning">adjusted</Badge>}
                </span>
                <span className="tabular-nums">
                  {formatUsd(l.amountUsdCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <PageHeader title="Month-to-date actuals" />
          <LoadingState label="Loading month-to-date view…" />
        </div>
      }
    >
      <MtdActualsPageInner />
    </Suspense>
  );
}