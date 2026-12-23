"use client";

import { useCallback, useEffect, useState } from "react";
import { HealthBadge } from "@/components/HealthBadge";
import { ProgressRow } from "@/components/ProgressRow";
import { Drawer } from "@/components/Drawer";
import { SuggestedFixedExpensesPanel } from "@/components/SuggestedFixedExpensesPanel";
import { formatUsd } from "@/lib/money";
import type { EffectiveLine, MtdSnapshot } from "@/lib/ledger";

export default function HomePage() {
  const [snap, setSnap] = useState<MtdSnapshot | null>(null);
  const [drawerBucket, setDrawerBucket] = useState<string | null>(null);
  const [drawerLines, setDrawerLines] = useState<EffectiveLine[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/mtd");
    setSnap(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openBucket = async (bucket: string) => {
    if (!snap) return;
    const start = `${snap.year}-${String(snap.month).padStart(2, "0")}-01`;
    const res = await fetch(
      `/api/transactions?startDate=${start}&endDate=${snap.asOf}&bucket=${encodeURIComponent(bucket)}`
    );
    const data = await res.json();
    setDrawerLines(data.transactions);
    setDrawerBucket(bucket);
  };

  if (!snap) {
    return <p className="text-ink-muted">Loading month-to-date view…</p>;
  }

  const totalDrawer = drawerLines
    .filter((l) => !l.excluded && l.amountUsdCents < 0)
    .reduce((a, l) => a + Math.abs(l.amountUsdCents), 0);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-ink-muted">
              {snap.year} · Month {snap.month} · as of {snap.asOf}
            </p>
            <h2 className="mt-1 text-xl font-semibold">Month-to-date actuals</h2>
          </div>
          <HealthBadge
            health={snap.overallHealth}
            label={snap.overallHealth === "green" ? "Looks steady" : "Something to review"}
          />
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">
            <span className="block text-xs uppercase tracking-wide">Committed MTD</span>
            <span className="mt-1 block text-2xl font-semibold text-ink">
              {formatUsd(-snap.fixedSpendMtdCents)}
            </span>
            <span className="mt-1 block text-xs">
              Must-fund costs (bills, loans, contractual)
            </span>
          </p>
          <p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">
            <span className="block text-xs uppercase tracking-wide">Discretionary MTD</span>
            <span className="mt-1 block text-2xl font-semibold text-ink">
              {formatUsd(-snap.variableSpendMtdCents)}
            </span>
            <span className="mt-1 block text-xs">
              Spend you can influence week to week
            </span>
          </p>
          <p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">
            <span className="block text-xs uppercase tracking-wide">Projected month-end net cash</span>
            <span className="mt-1 block text-2xl font-semibold text-ink">
              {formatUsd(snap.projectedMonthEndCashCents)}
            </span>
            Target {formatUsd(snap.monthlyNetCashTargetCents)} / mo
            <span className="mt-2 block">
              <HealthBadge health={snap.cashHealth} />
            </span>
          </p>
          <p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">
            <span className="block text-xs uppercase tracking-wide">Checking cash flow MTD</span>
            <span className="mt-1 block text-2xl font-semibold text-ink">
              {formatUsd(snap.mtdCashFlowCents)}
            </span>
            Accrual spend uses card & purchase timing; this lane tracks cash in and out of checking.
          </p>
        </div>
      </section>

      <SuggestedFixedExpensesPanel minConfidence={0.55} compact />

      <section>
        <h3 className="mb-3 text-lg font-semibold">Discretionary spend buckets</h3>
        <p className="mb-3 text-sm text-ink-muted">
          Variable limits — not committed obligations.
        </p>
        <div className="grid gap-3">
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
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="mb-3 text-lg font-semibold">Recurring bills</h3>
          <ul className="space-y-2">
            {snap.recurringBills.map((bill) => (
              <li
                key={bill.id}
                className="flex items-center justify-between rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200"
              >
                <div>
                  <p className="font-medium">{bill.name}</p>
                  <p className="text-sm text-ink-muted">
                    Due ~day {bill.expectedDayOfMonth} · {formatUsd(bill.expectedAmountCents)}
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
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-lg font-semibold">Sinking funds</h3>
          <ul className="space-y-2">
            {snap.sinkingFunds.map((fund) => (
              <li
                key={fund.id}
                className="rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{fund.name}</p>
                  <HealthBadge health={fund.health} />
                </div>
                <p className="text-sm text-ink-muted">
                  Reserved YTD {formatUsd(fund.reservedYtdCents)} · Cash paid MTD{" "}
                  {formatUsd(fund.cashPaidMtdCents)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {snap.oneOffs.length > 0 && (
        <section>
          <h3 className="mb-3 text-lg font-semibold">One-offs this month</h3>
          <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
            {snap.oneOffs.map((l) => (
              <li key={l.masterId} className="flex justify-between px-4 py-3 text-sm">
                <span>
                  {l.date} · {l.merchantDisplay} ({l.bucket})
                </span>
                <span className="font-medium">{formatUsd(l.amountUsdCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Drawer
        open={Boolean(drawerBucket)}
        onClose={() => setDrawerBucket(null)}
        title={drawerBucket ? `${drawerBucket} — MTD` : ""}
      >
        <p className="mb-4 text-sm text-ink-muted">
          Reconciled spend: <strong>{formatUsd(totalDrawer)}</strong>
        </p>
        <ul className="space-y-2 text-sm">
          {drawerLines.map((l) => (
            <li
              key={`${l.masterId}-${l.splitId}`}
              className="flex justify-between gap-2 border-b border-slate-100 pb-2"
            >
              <span>
                {l.date} · {l.merchantDisplay}
                {l.hasOverride && (
                  <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs">adjusted</span>
                )}
              </span>
              <span>{formatUsd(l.amountUsdCents)}</span>
            </li>
          ))}
        </ul>
      </Drawer>
    </div>
  );
}