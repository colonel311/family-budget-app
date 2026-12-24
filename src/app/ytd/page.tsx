"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ComposedChart,
} from "recharts";
import { SankeyDiagram } from "@/components/SankeyDiagram";
import { Drawer } from "@/components/Drawer";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatTile,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";
import type { YtdSnapshot } from "@/lib/ledger";
import { apiFetch } from "@/lib/api-fetch";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CHART = {
  inflow: "#1b7f5a",
  outflow: "#c03530",
  net: "#1a1f2e",
  target: "#2563eb",
  neutral: "#64748b",
} as const;

export default function YtdPage() {
  const [snap, setSnap] = useState<YtdSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [merchantDrawer, setMerchantDrawer] = useState<{
    bucket: string;
    merchants: {
      merchant: string;
      count: number;
      totalCents: number;
      pctOfBucket: number;
    }[];
    totalCents: number;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/ytd");
      if (!res.ok) {
        throw new Error("Could not load year-to-date cash and P&L.");
      }
      setSnap(await res.json());
    } catch (err) {
      setSnap(null);
      setError(
        err instanceof Error
          ? err.message
          : "Could not load year-to-date cash and P&L.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onNodeClick = async (nodeId: string) => {
    if (!nodeId.startsWith("bucket:")) return;
    const b = nodeId.replace("bucket:", "");
    const res = await apiFetch(`/api/merchants?bucket=${encodeURIComponent(b)}`);
    if (res.ok) {
      setMerchantDrawer(await res.json());
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Year-to-date cash & P&L" />
        <LoadingState label="Loading year-to-date view…" />
      </div>
    );
  }

  if (error || !snap) {
    return (
      <div className="space-y-8">
        <PageHeader title="Year-to-date cash & P&L" />
        <ErrorState
          title="Could not load year-to-date view"
          message={error ?? "The year-to-date snapshot was unavailable."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const chartData = snap.monthlyCashTrend.map((row) => ({
    name: MONTHS[row.month - 1],
    inflow: row.inflowCents / 100,
    outflow: row.outflowCents / 100,
    net: row.netCents / 100,
    target: row.targetCents / 100,
  }));

  const hasChartData = chartData.some(
    (row) => row.inflow !== 0 || row.outflow !== 0 || row.net !== 0,
  );

  return (
    <>
      <div className="space-y-8">
        <PageHeader
          title="Year-to-date cash & P&L"
          subtitle="Accrual lane, excluding transfers and card payoffs"
        />

        <Card as="section" variant="page">
          <div className="grid gap-4 md:grid-cols-2">
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="YTD income"
                value={formatUsd(snap.incomeCents)}
              />
            </Card>
            <Card variant="compact" className="bg-surface">
              <StatTile
                label="Operating surplus"
                value={formatUsd(snap.operatingSurplusCents)}
                helper="Income minus classified spend"
              />
            </Card>
          </div>
        </Card>

        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Income flow (Sankey)</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Click a category node for merchant breakdown. Hover for % of
              income.
            </p>
          </div>
          {snap.sankeyNodes.length === 0 ? (
            <EmptyState
              title="No income flow to show"
              description="Year-to-date income and spending will appear here once the ledger has activity."
            />
          ) : (
            <SankeyDiagram
              nodes={snap.sankeyNodes}
              links={snap.sankeyLinks}
              onNodeClick={onNodeClick}
            />
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Monthly net cash (checking)</h2>
          {!hasChartData ? (
            <EmptyState
              title="No monthly cash trend"
              description="Checking inflows and outflows will appear here once cash activity is imported."
            />
          ) : (
            <Card variant="compact">
              <div
                role="img"
                aria-label="Monthly checking inflows, outflows, net cash, and target"
                className="h-80"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={CHART.neutral}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: CHART.net, fontSize: 12 }}
                    />
                    <YAxis
                      tick={{ fill: CHART.net, fontSize: 12 }}
                      tickFormatter={(value: number) =>
                        value.toLocaleString("en-US")
                      }
                    />
                    <Tooltip
                      formatter={(v: number) => formatUsd(Math.round(v * 100))}
                      contentStyle={{
                        borderRadius: 8,
                        borderColor: "#e2e8f0",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="inflow" fill={CHART.inflow} name="Inflows" />
                    <Bar
                      dataKey="outflow"
                      fill={CHART.outflow}
                      name="Outflows"
                    />
                    <Line
                      type="monotone"
                      dataKey="net"
                      stroke={CHART.net}
                      name="Net"
                    />
                    <Line
                      type="monotone"
                      dataKey="target"
                      stroke={CHART.target}
                      strokeDasharray="4 4"
                      name="Target"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </section>
      </div>

      <Drawer
        open={Boolean(merchantDrawer)}
        onClose={() => setMerchantDrawer(null)}
        title={
          merchantDrawer
            ? `${merchantDrawer.bucket} merchants (YTD)`
            : "Merchant breakdown"
        }
      >
        {merchantDrawer && (
          <>
            <p className="mb-4 text-sm tabular-nums text-ink-muted">
              Bucket total {formatUsd(merchantDrawer.totalCents)}
            </p>
            {merchantDrawer.merchants.length === 0 ? (
              <EmptyState
                title="No merchants"
                description="This category has no year-to-date merchant activity."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[320px] text-left text-sm">
                  <thead>
                    <tr className="border-b text-ink-muted">
                      <th scope="col" className="py-2 pr-2">
                        Merchant
                      </th>
                      <th scope="col" className="py-2 pr-2 text-right">
                        #
                      </th>
                      <th scope="col" className="py-2 pr-2 text-right">
                        YTD
                      </th>
                      <th scope="col" className="py-2 text-right">
                        %
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {merchantDrawer.merchants.map((m) => (
                      <tr key={m.merchant} className="border-b border-slate-100">
                        <td className="py-2 pr-2">{m.merchant}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">
                          {m.count}
                        </td>
                        <td className="py-2 pr-2 text-right tabular-nums">
                          {formatUsd(m.totalCents)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {m.pctOfBucket.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
