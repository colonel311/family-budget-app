"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DataPersistencePanel,
  type BackupRow,
} from "@/components/settings/DataPersistencePanel";
import { SuggestedFixedExpensesPanel } from "@/components/SuggestedFixedExpensesPanel";
import { formatUsd, parseUsdToCents } from "@/lib/money";

type SettingsPayload = {
  dataInfo?: {
    databasePath: string;
    databaseExists: boolean;
    databaseSizeBytes: number;
    backupsDirectory: string;
  };
  settings: { monthlyNetCashTargetCents: number } | null;
  categoryLimits: { id: number; bucket: string; monthlyLimitCents: number }[];
  recurringBills: {
    id: number;
    name: string;
    bucket: string;
    expectedAmountCents: number;
    expectedDayOfMonth: number;
  }[];
  sinkingFunds: {
    id: number;
    name: string;
    bucket: string;
    monthlyReserveCents: number;
  }[];
};

export default function SettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [cashTarget, setCashTarget] = useState("500");
  const [saved, setSaved] = useState(false);
  const [dataInfo, setDataInfo] = useState<SettingsPayload["dataInfo"] | null>(
    null
  );
  const [backups, setBackups] = useState<BackupRow[]>([]);

  const refreshDataPanel = useCallback(async () => {
    const res = await fetch("/api/data/backups");
    if (!res.ok) return;
    const d = await res.json();
    setDataInfo(d.dataInfo ?? null);
    setBackups(d.backups ?? []);
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => {
        if (!r.ok) throw new Error("Could not load settings");
        return r.json();
      })
      .then((d: SettingsPayload) => {
        setData({
          settings: d.settings ?? null,
          categoryLimits: d.categoryLimits ?? [],
          recurringBills: d.recurringBills ?? [],
          sinkingFunds: d.sinkingFunds ?? [],
        });
        setDataInfo(d.dataInfo ?? null);
        if (d.settings) {
          setCashTarget(String(d.settings.monthlyNetCashTargetCents / 100));
        }
      })
      .catch(() => {
        setData({
          settings: null,
          categoryLimits: [],
          recurringBills: [],
          sinkingFunds: [],
        });
      });
    void refreshDataPanel();
  }, [refreshDataPanel]);

  const save = async () => {
    if (!data) return;
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        monthlyNetCashTargetCents: parseUsdToCents(cashTarget),
        categoryLimits: data.categoryLimits,
      }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (!data) return <p className="text-ink-muted">Loading settings…</p>;

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-xl font-semibold">Budget settings</h2>

      <SuggestedFixedExpensesPanel minConfidence={0.5} />

      <label className="block text-sm">
        Monthly net cash target (checking)
        <input
          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
          value={cashTarget}
          onChange={(e) => setCashTarget(e.target.value)}
        />
        <span className="text-xs text-ink-muted">Positive = surplus target (e.g. 500 for +$500/mo)</span>
      </label>

      <section>
        <h3 className="font-medium">Discretionary category limits</h3>
        <p className="mt-1 text-xs text-ink-muted">
          Groceries, dining, and similar buckets stay discretionary unless you mark them committed in data.
        </p>
        <ul className="mt-2 space-y-2">
          {data.categoryLimits.map((row, idx) => (
            <li key={row.bucket} className="flex items-center gap-2 text-sm">
              <span className="w-32">{row.bucket}</span>
              <input
                type="number"
                className="rounded-lg border border-slate-200 px-2 py-1"
                value={row.monthlyLimitCents / 100}
                onChange={(e) => {
                  const next = [...data.categoryLimits];
                  next[idx] = {
                    ...row,
                    monthlyLimitCents: Math.round(Number(e.target.value) * 100),
                  };
                  setData({ ...data, categoryLimits: next });
                }}
              />
              <span className="text-ink-muted">/ month</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="font-medium">Recurring bills</h3>
        <ul className="mt-2 space-y-1 text-sm text-ink-muted">
          {data.recurringBills.map((b) => (
            <li key={b.id}>
              {b.name} — {formatUsd(b.expectedAmountCents)} on day {b.expectedDayOfMonth}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="font-medium">Sinking funds</h3>
        <ul className="mt-2 space-y-1 text-sm text-ink-muted">
          {data.sinkingFunds.map((f) => (
            <li key={f.id}>
              {f.name} — reserve {formatUsd(f.monthlyReserveCents)}/mo ({f.bucket})
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        onClick={save}
        className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
      >
        Save settings
      </button>
      {saved && <span className="ml-3 text-sm text-health-green">Saved</span>}

      <DataPersistencePanel
        dataInfo={dataInfo ?? null}
        backups={backups}
        onRefresh={refreshDataPanel}
      />
    </div>
  );
}