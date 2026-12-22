"use client";

import { useEffect, useState } from "react";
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
import { formatUsd } from "@/lib/money";
import type { YtdSnapshot } from "@/lib/ledger";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function YtdPage() {
  const [snap, setSnap] = useState<YtdSnapshot | null>(null);
  const [merchantDrawer, setMerchantDrawer] = useState<{
    bucket: string;
    merchants: { merchant: string; count: number; totalCents: number; pctOfBucket: number }[];
    totalCents: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/ytd")
      .then((r) => r.json())
      .then(setSnap);
  }, []);

  const onNodeClick = async (nodeId: string) => {
    if (!nodeId.startsWith("bucket:")) return;
    const b = nodeId.replace("bucket:", "");
    const res = await fetch(`/api/merchants?bucket=${encodeURIComponent(b)}`);
    if (res.ok) {
      setMerchantDrawer(await res.json());
    }
  };

  if (!snap) return <p className="text-ink-muted">Loading year-to-date view…</p>;

  const chartData = snap.monthlyCashTrend.map((row) => ({
    name: MONTHS[row.month - 1],
    inflow: row.inflowCents / 100,
    outflow: row.outflowCents / 100,
    net: row.netCents / 100,
    target: row.targetCents / 100,
  }));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <h2 className="text-xl font-semibold">Year-to-date big picture</h2>
        <p className="mt-2 text-sm text-ink-muted">
          YTD income {formatUsd(snap.incomeCents)} · Operating surplus{" "}
          {formatUsd(snap.operatingSurplusCents)} (accrual lane, excl. transfers & card payoffs)
        </p>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold">Income flow (Sankey)</h3>
        <p className="mb-2 text-sm text-ink-muted">
          Click a category node for merchant breakdown. Hover for % of income.
        </p>
        <SankeyDiagram
          nodes={snap.sankeyNodes}
          links={snap.sankeyLinks}
          onNodeClick={onNodeClick}
        />
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold">Monthly net cash (checking)</h3>
        <div className="h-80 rounded-xl bg-white p-4 ring-1 ring-slate-200">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip formatter={(v: number) => formatUsd(Math.round(v * 100))} />
              <Legend />
              <Bar dataKey="inflow" fill="#1b7f5a" name="Inflows" />
              <Bar dataKey="outflow" fill="#c03530" name="Outflows" />
              <Line type="monotone" dataKey="net" stroke="#1a1f2e" name="Net" />
              <Line type="monotone" dataKey="target" stroke="#3b82f6" strokeDasharray="4 4" name="Target" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <Drawer
        open={Boolean(merchantDrawer)}
        onClose={() => setMerchantDrawer(null)}
        title={merchantDrawer ? `${merchantDrawer.bucket} merchants (YTD)` : ""}
      >
        {merchantDrawer && (
          <>
            <p className="mb-3 text-sm text-ink-muted">
              Bucket total {formatUsd(merchantDrawer.totalCents)}
            </p>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-ink-muted">
                  <th className="py-2 pr-2">Merchant</th>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">YTD</th>
                  <th className="py-2">%</th>
                </tr>
              </thead>
              <tbody>
                {merchantDrawer.merchants.map((m) => (
                  <tr key={m.merchant} className="border-b border-slate-100">
                    <td className="py-2 pr-2">{m.merchant}</td>
                    <td className="py-2 pr-2">{m.count}</td>
                    <td className="py-2 pr-2">{formatUsd(m.totalCents)}</td>
                    <td className="py-2">{m.pctOfBucket.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Drawer>
    </div>
  );
}