"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/money";
import type { EffectiveLine } from "@/lib/ledger";
import type { TransactionKind } from "@/db/schema";

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

export default function TransactionsPage() {
  const [rows, setRows] = useState<EffectiveLine[]>([]);
  const [search, setSearch] = useState("");
  const [bucket, setBucket] = useState("");
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false);
  const [overriddenOnly, setOverriddenOnly] = useState(false);
  const [oneOffOnly, setOneOffOnly] = useState(false);
  const [selected, setSelected] = useState<EffectiveLine | null>(null);
  const [master, setMaster] = useState<{
    merchantRaw: string;
    descriptionRaw: string;
    amountUsdCents: number;
  } | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (bucket) params.set("bucket", bucket);
    if (uncategorizedOnly) params.set("uncategorizedOnly", "1");
    if (overriddenOnly) params.set("overriddenOnly", "1");
    if (oneOffOnly) params.set("oneOffOnly", "1");
    const res = await fetch(`/api/transactions?${params}`);
    const data = await res.json();
    setRows(data.transactions);
  }, [search, bucket, uncategorizedOnly, overriddenOnly, oneOffOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const selectRow = async (row: EffectiveLine) => {
    setSelected(row);
    const res = await fetch(`/api/transactions/${row.masterId}`);
    if (res.ok) {
      const data = await res.json();
      setMaster(data.master);
    }
  };

  const patch = async (updates: Record<string, unknown>) => {
    if (!selected) return;
    await fetch(`/api/transactions/${selected.masterId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    await load();
    selectRow({ ...selected, ...updates } as EffectiveLine);
  };

  const resetMaster = async () => {
    if (!selected) return;
    await fetch(`/api/transactions/${selected.masterId}`, { method: "DELETE" });
    setSelected(null);
    setMaster(null);
    load();
  };

  const createRule = async () => {
    if (!selected) return;
    await fetch(`/api/transactions/${selected.masterId}/rule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bucket: selected.bucket,
        kind: selected.kind,
      }),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Transactions workbench</h2>
        <p className="text-sm text-ink-muted">
          Edits apply to the override layer only — master import data stays immutable.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
        <input
          className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          placeholder="Search merchant or notes"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <input
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          placeholder="Bucket filter"
          value={bucket}
          onChange={(e) => setBucket(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={uncategorizedOnly}
            onChange={(e) => setUncategorizedOnly(e.target.checked)}
          />
          Uncategorized
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overriddenOnly}
            onChange={(e) => setOverriddenOnly(e.target.checked)}
          />
          Adjusted only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={oneOffOnly}
            onChange={(e) => setOneOffOnly(e.target.checked)}
          />
          One-off
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-slate-200">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="border-b bg-surface text-ink-muted">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Merchant</th>
              <th className="p-3">Account</th>
              <th className="p-3">Bucket</th>
              <th className="p-3">Kind</th>
              <th className="p-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={`${r.masterId}-${r.splitId}`}
                className="cursor-pointer border-b border-slate-100 hover:bg-surface"
                onClick={() => selectRow(r)}
              >
                <td className="p-3 whitespace-nowrap">{r.date}</td>
                <td className="p-3">
                  {r.merchantDisplay}
                  {(r.hasOverride || r.hasSplits) && (
                    <span className="ml-2 rounded bg-amber-50 px-1.5 text-xs text-amber-800">
                      adjusted
                    </span>
                  )}
                  {r.oneOff && (
                    <span className="ml-1 rounded bg-slate-100 px-1.5 text-xs">one-off</span>
                  )}
                </td>
                <td className="p-3">{r.account}</td>
                <td className="p-3">{r.bucket}</td>
                <td className="p-3">{r.kind}</td>
                <td className="p-3 text-right font-medium">{formatUsd(r.amountUsdCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
          <h3 className="font-semibold">Edit override</h3>
          {master && (
            <p className="mt-1 text-xs text-ink-muted">
              Master: {master.merchantRaw} · {master.descriptionRaw} ·{" "}
              {formatUsd(master.amountUsdCents)}
            </p>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Bucket
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={selected.bucket}
                onChange={(e) => setSelected({ ...selected, bucket: e.target.value })}
                onBlur={() => patch({ bucket: selected.bucket })}
              />
            </label>
            <label className="text-sm">
              Kind
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={selected.kind}
                onChange={(e) => {
                  const kind = e.target.value as TransactionKind;
                  setSelected({ ...selected, kind });
                  patch({ kind });
                }}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              Display name
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={selected.merchantDisplay}
                onChange={(e) =>
                  setSelected({ ...selected, merchantDisplay: e.target.value })
                }
                onBlur={() => patch({ merchantDisplay: selected.merchantDisplay })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.oneOff}
                onChange={(e) => {
                  setSelected({ ...selected, oneOff: e.target.checked });
                  patch({ oneOff: e.target.checked });
                }}
              />
              One-off expense
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-ink px-3 py-2 text-sm text-white"
              onClick={createRule}
            >
              Create rule from merchant
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              onClick={resetMaster}
            >
              Reset to master
            </button>
          </div>
        </div>
      )}
    </div>
  );
}