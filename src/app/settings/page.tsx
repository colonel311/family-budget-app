"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DataPersistencePanel,
  type BackupRow,
} from "@/components/settings/DataPersistencePanel";
import { SuggestedFixedExpensesPanel } from "@/components/SuggestedFixedExpensesPanel";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import { formatUsd, parseUsdToCents } from "@/lib/money";
import { apiFetch } from "@/lib/api-fetch";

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
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataInfo, setDataInfo] = useState<SettingsPayload["dataInfo"] | null>(
    null
  );
  const [backups, setBackups] = useState<BackupRow[]>([]);

  const refreshDataPanel = useCallback(async () => {
    const res = await apiFetch("/api/data/backups");
    if (!res.ok) return;
    const d = await res.json();
    setDataInfo(d.dataInfo ?? null);
    setBackups(d.backups ?? []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/settings");
      if (!res.ok) throw new Error("Could not load settings.");
      const d = (await res.json()) as SettingsPayload;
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
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error ? err.message : "Could not load settings."
      );
    } finally {
      setLoading(false);
    }
    void refreshDataPanel();
  }, [refreshDataPanel]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!data) return;
    setSaveError(null);
    setSaved(false);
    setSaving(true);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthlyNetCashTargetCents: parseUsdToCents(cashTarget),
          categoryLimits: data.categoryLimits,
        }),
      });
      if (!res.ok) {
        throw new Error("Could not save settings.");
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save settings."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Budget settings" />
        <LoadingState label="Loading settings…" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-8">
        <PageHeader title="Budget settings" />
        <ErrorState
          title="Could not load settings"
          message={error ?? "Settings were unavailable."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Budget settings"
        subtitle="Set the monthly cash target, discretionary limits, and keep a local copy of this household’s data."
      />

      <SuggestedFixedExpensesPanel minConfidence={0.5} />

      <Card as="section" variant="page">
        <h2 className="text-lg font-semibold text-ink">Cash target</h2>
        <p className="mt-1 text-sm text-ink-muted">
          How much checking should be ahead by month-end.
        </p>
        <div className="mt-4 max-w-md">
          <Field
            label="Monthly net cash target (checking)"
            helper="Positive means a surplus target, for example 500 for +$500 per month."
          >
            <TextInput
              inputMode="decimal"
              className="tabular-nums"
              value={cashTarget}
              onChange={(e) => setCashTarget(e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card as="section" variant="page">
        <h2 className="text-lg font-semibold text-ink">
          Discretionary category limits
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Groceries, dining, and similar buckets stay discretionary unless you
          mark them committed in data.
        </p>
        {data.categoryLimits.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No category limits"
              description="Discretionary monthly limits will appear here once they are configured."
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {data.categoryLimits.map((row, idx) => (
              <li key={row.bucket}>
                <Field
                  label={`${row.bucket} monthly limit`}
                  helper="Dollars per month"
                >
                  <TextInput
                    type="number"
                    inputMode="decimal"
                    className="tabular-nums"
                    value={row.monthlyLimitCents / 100}
                    onChange={(e) => {
                      const next = [...data.categoryLimits];
                      next[idx] = {
                        ...row,
                        monthlyLimitCents: Math.round(
                          Number(e.target.value) * 100
                        ),
                      };
                      setData({ ...data, categoryLimits: next });
                    }}
                  />
                </Field>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card as="section" variant="page">
          <h2 className="text-lg font-semibold text-ink">Recurring bills</h2>
          {data.recurringBills.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No recurring bills"
                description="Linked bills will appear here with due dates and expected amounts."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {data.recurringBills.map((bill) => (
                <li key={bill.id}>
                  <Card variant="compact" className="bg-surface">
                    <p className="font-medium text-ink">{bill.name}</p>
                    <p className="mt-1 text-sm tabular-nums text-ink-muted">
                      {formatUsd(bill.expectedAmountCents)} on day{" "}
                      {bill.expectedDayOfMonth}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card as="section" variant="page">
          <h2 className="text-lg font-semibold text-ink">Sinking funds</h2>
          {data.sinkingFunds.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No sinking funds"
                description="Reserve funds will appear here with the monthly amount set aside."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {data.sinkingFunds.map((fund) => (
                <li key={fund.id}>
                  <Card variant="compact" className="bg-surface">
                    <p className="font-medium text-ink">{fund.name}</p>
                    <p className="mt-1 text-sm tabular-nums text-ink-muted">
                      Reserve {formatUsd(fund.monthlyReserveCents)}/mo ·{" "}
                      {fund.bucket}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {saveError ? (
        <StatusBanner variant="destructive" title="Could not save settings">
          {saveError}
        </StatusBanner>
      ) : null}
      {saved ? (
        <StatusBanner variant="positive" title="Settings saved">
          Your cash target and category limits are updated.
        </StatusBanner>
      ) : null}

      <div>
        <Button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </div>

      <DataPersistencePanel
        dataInfo={dataInfo ?? null}
        backups={backups}
        onRefresh={refreshDataPanel}
      />
    </div>
  );
}
