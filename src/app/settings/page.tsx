"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DataPersistencePanel,
  type BackupRow,
} from "@/components/settings/DataPersistencePanel";
import {
  RecurringBillsEditor,
  type RecurringBillRow,
} from "@/components/settings/RecurringBillsEditor";
import {
  AccountsEditor,
  type AccountRow,
} from "@/components/settings/AccountsEditor";
import {
  SinkingFundsEditor,
  type SinkingFundRow,
} from "@/components/settings/SinkingFundsEditor";
import { SuggestedFixedExpensesPanel } from "@/components/SuggestedFixedExpensesPanel";
import { FixedDemotionConfirmBanner } from "@/components/settings/FixedDemotionConfirmBanner";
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
import {
  detectFixedSpendClassDemotions,
  formatBlockedDiscretionaryMove,
  listCommittedAnchors,
  type FixedSpendClassDemotion,
  type SettingsGuardrailSnapshot,
} from "@/lib/fixed-category-guardrail";
import { parseUsdToCents } from "@/lib/money";
import { apiFetch } from "@/lib/api-fetch";

type SettingsPayload = {
  dataInfo?: {
    databasePath: string;
    databaseExists: boolean;
    databaseSizeBytes: number;
    backupsDirectory: string;
  };
  settings: { monthlyNetCashTargetCents: number } | null;
  categoryLimits: {
    id: number;
    bucket: string;
    monthlyLimitCents: number;
    spendClass: "fixed" | "variable";
  }[];
  recurringBills: RecurringBillRow[];
  sinkingFunds: SinkingFundRow[];
  accounts: AccountRow[];
};

function billsForApi(bills: RecurringBillRow[]) {
  return bills.map((bill) => {
    const { id, name, bucket, expectedAmountCents, expectedDayOfMonth } = bill;
    const row = {
      name: name.trim(),
      bucket: bucket.trim(),
      expectedAmountCents,
      expectedDayOfMonth,
    };
    return id !== undefined ? { ...row, id } : row;
  });
}

function accountsForApi(rows: AccountRow[]) {
  return rows.map((acct) => {
    const { id, name, type } = acct;
    const row = { name: name.trim(), type };
    return id !== undefined ? { ...row, id } : row;
  });
}

function toGuardrailSnapshot(data: SettingsPayload): SettingsGuardrailSnapshot {
  return {
    categoryLimits: data.categoryLimits.map(({ bucket, spendClass }) => ({
      bucket,
      spendClass,
    })),
    recurringBills: data.recurringBills.map(({ bucket, name }) => ({
      bucket,
      name,
    })),
    sinkingFunds: data.sinkingFunds.map(({ bucket, name }) => ({
      bucket,
      name,
    })),
  };
}

function fundsForApi(funds: SinkingFundRow[]) {
  return funds.map((fund) => {
    const { id, name, bucket, monthlyReserveCents } = fund;
    const row = {
      name: name.trim(),
      bucket: bucket.trim(),
      monthlyReserveCents,
    };
    return id !== undefined ? { ...row, id } : row;
  });
}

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
  const [savedSnapshot, setSavedSnapshot] =
    useState<SettingsGuardrailSnapshot | null>(null);
  const [blockedMoveMessage, setBlockedMoveMessage] = useState<string | null>(
    null
  );
  const [pendingSaveDemotions, setPendingSaveDemotions] = useState<
    FixedSpendClassDemotion[] | null
  >(null);
  const [pendingCategoryDemotion, setPendingCategoryDemotion] = useState<
    string | null
  >(null);
  const [pendingBillRemove, setPendingBillRemove] = useState<{
    index: number;
    demotions: FixedSpendClassDemotion[];
  } | null>(null);
  const [pendingFundRemove, setPendingFundRemove] = useState<{
    index: number;
    demotions: FixedSpendClassDemotion[];
  } | null>(null);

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
      const payload: SettingsPayload = {
        settings: d.settings ?? null,
        categoryLimits: d.categoryLimits ?? [],
        recurringBills: d.recurringBills ?? [],
        sinkingFunds: d.sinkingFunds ?? [],
        accounts: d.accounts ?? [],
      };
      setData(payload);
      setSavedSnapshot(toGuardrailSnapshot(payload));
      setPendingSaveDemotions(null);
      setPendingCategoryDemotion(null);
      setPendingBillRemove(null);
      setPendingFundRemove(null);
      setBlockedMoveMessage(null);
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

  const persistSettings = async () => {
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
          categoryLimits: data.categoryLimits.map(
            ({ bucket, monthlyLimitCents, spendClass }) => ({
              bucket,
              monthlyLimitCents,
              spendClass,
            })
          ),
          recurringBills: billsForApi(data.recurringBills),
          sinkingFunds: fundsForApi(data.sinkingFunds),
          accounts: accountsForApi(data.accounts),
        }),
      });
      if (!res.ok) {
        let message = "Could not save settings.";
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody.error) message = errBody.error;
        } catch {
          /* use default */
        }
        throw new Error(message);
      }
      setSaved(true);
      await load();
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!data || !savedSnapshot) return;
    const demotions = detectFixedSpendClassDemotions(
      savedSnapshot,
      toGuardrailSnapshot(data)
    );
    if (demotions.length > 0) {
      setPendingSaveDemotions(demotions);
      return;
    }
    await persistSettings();
  };

  const applyCategoryDemotion = (bucket: string) => {
    if (!data) return;
    const next = [...data.categoryLimits];
    const idx = next.findIndex((r) => r.bucket === bucket);
    if (idx >= 0) {
      next[idx] = { ...next[idx], spendClass: "variable" };
    } else {
      next.push({
        id: 0,
        bucket,
        monthlyLimitCents: 0,
        spendClass: "variable",
      });
    }
    setData({ ...data, categoryLimits: next });
    setPendingCategoryDemotion(null);
    setBlockedMoveMessage(null);
  };

  const requestMoveToDiscretionary = (bucket: string) => {
    if (!data) return;
    const anchors = listCommittedAnchors(bucket, toGuardrailSnapshot(data));
    const needsBillOrFund = anchors.some((a) => a.kind !== "category_limit");
    if (needsBillOrFund) {
      setBlockedMoveMessage(formatBlockedDiscretionaryMove(bucket, anchors));
      setPendingCategoryDemotion(null);
      return;
    }
    setBlockedMoveMessage(null);
    setPendingCategoryDemotion(bucket);
  };

  const requestRemoveBill = (index: number) => {
    if (!data) return;
    const nextBills = data.recurringBills.filter((_, i) => i !== index);
    const demotions = detectFixedSpendClassDemotions(
      toGuardrailSnapshot(data),
      toGuardrailSnapshot({ ...data, recurringBills: nextBills })
    );
    if (demotions.length === 0) {
      setData({ ...data, recurringBills: nextBills });
      return;
    }
    setPendingBillRemove({ index, demotions });
  };

  const confirmRemoveBill = () => {
    if (!data || !pendingBillRemove) return;
    const nextBills = data.recurringBills.filter(
      (_, i) => i !== pendingBillRemove.index
    );
    setData({ ...data, recurringBills: nextBills });
    setPendingBillRemove(null);
  };

  const requestRemoveFund = (index: number) => {
    if (!data) return;
    const nextFunds = data.sinkingFunds.filter((_, i) => i !== index);
    const demotions = detectFixedSpendClassDemotions(
      toGuardrailSnapshot(data),
      toGuardrailSnapshot({ ...data, sinkingFunds: nextFunds })
    );
    if (demotions.length === 0) {
      setData({ ...data, sinkingFunds: nextFunds });
      return;
    }
    setPendingFundRemove({ index, demotions });
  };

  const confirmRemoveFund = () => {
    if (!data || !pendingFundRemove) return;
    const nextFunds = data.sinkingFunds.filter(
      (_, i) => i !== pendingFundRemove.index
    );
    setData({ ...data, sinkingFunds: nextFunds });
    setPendingFundRemove(null);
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

      {blockedMoveMessage ? (
        <StatusBanner variant="warning" title="Still a committed bucket">
          {blockedMoveMessage}
        </StatusBanner>
      ) : null}

      {pendingCategoryDemotion ? (
        <FixedDemotionConfirmBanner
          demotions={[
            {
              bucket: pendingCategoryDemotion,
              summary: `“${pendingCategoryDemotion}” will count as discretionary instead of committed.`,
            },
          ]}
          onConfirm={() => applyCategoryDemotion(pendingCategoryDemotion)}
          onCancel={() => setPendingCategoryDemotion(null)}
        />
      ) : null}

      {pendingBillRemove ? (
        <FixedDemotionConfirmBanner
          demotions={pendingBillRemove.demotions}
          confirmLabel="Yes, remove bill"
          onConfirm={confirmRemoveBill}
          onCancel={() => setPendingBillRemove(null)}
        />
      ) : null}

      {pendingFundRemove ? (
        <FixedDemotionConfirmBanner
          demotions={pendingFundRemove.demotions}
          confirmLabel="Yes, remove fund"
          onConfirm={confirmRemoveFund}
          onCancel={() => setPendingFundRemove(null)}
        />
      ) : null}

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

      {(() => {
        const discretionary = data.categoryLimits.filter(
          (r) => r.spendClass === "variable"
        );
        const committed = data.categoryLimits.filter(
          (r) => r.spendClass === "fixed"
        );
        const limitField = (
          row: (typeof data.categoryLimits)[number],
          helper: string
        ) => (
          <Field
            label={`${row.bucket} monthly limit`}
            helper={helper}
          >
            <TextInput
              type="number"
              inputMode="decimal"
              className="tabular-nums"
              value={row.monthlyLimitCents / 100}
              onChange={(e) => {
                const next = [...data.categoryLimits];
                const globalIdx = data.categoryLimits.findIndex(
                  (r) => r.bucket === row.bucket
                );
                if (globalIdx < 0) return;
                next[globalIdx] = {
                  ...row,
                  monthlyLimitCents: Math.round(
                    Number(e.target.value) * 100
                  ),
                };
                setData({ ...data, categoryLimits: next });
              }}
            />
          </Field>
        );
        return (
          <>
            <Card as="section" variant="page">
              <h2 className="text-lg font-semibold text-ink">
                Discretionary category limits
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Pulled from your ledger — new buckets appear when transactions
                land in them. Set a monthly limit to track pace on MTD.
              </p>
              {discretionary.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No discretionary categories yet"
                    description="Categorize spending into household buckets or import transactions to populate this list."
                  />
                </div>
              ) : (
                <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                  {discretionary.map((row) => (
                    <li key={row.bucket}>
                      {limitField(
                        row,
                        row.id === 0
                          ? "New from your data — save to keep this limit"
                          : "Dollars per month"
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card as="section" variant="page">
              <h2 className="text-lg font-semibold text-ink">
                Committed category limits
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Expected monthly totals for must-fund buckets (also driven by
                recurring bills). MTD compares spend to these expectations.
              </p>
              {committed.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No committed limits"
                    description="Add recurring bills or fixed category limits to see committed totals."
                  />
                </div>
              ) : (
                <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                  {committed.map((row) => (
                    <li key={row.bucket} className="space-y-2">
                      {limitField(
                        row,
                        "Expected monthly spend (bill amount overrides when linked)"
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => requestMoveToDiscretionary(row.bucket)}
                      >
                        Move to discretionary
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        );
      })()}

      <Card as="section" variant="page">
        <AccountsEditor
          accounts={data.accounts}
          onChange={(accounts) => setData({ ...data, accounts })}
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card as="section" variant="page">
          <RecurringBillsEditor
            bills={data.recurringBills}
            onChange={(recurringBills) =>
              setData({ ...data, recurringBills })
            }
            onRemoveAt={requestRemoveBill}
          />
        </Card>

        <Card as="section" variant="page">
          <SinkingFundsEditor
            funds={data.sinkingFunds}
            onChange={(sinkingFunds) => setData({ ...data, sinkingFunds })}
            onRemoveAt={requestRemoveFund}
          />
        </Card>
      </div>

      {pendingSaveDemotions ? (
        <FixedDemotionConfirmBanner
          demotions={pendingSaveDemotions}
          confirmLabel="Yes, save changes"
          confirming={saving}
          onConfirm={() => {
            setPendingSaveDemotions(null);
            void persistSettings();
          }}
          onCancel={() => setPendingSaveDemotions(null)}
        />
      ) : null}

      {saveError ? (
        <StatusBanner variant="destructive" title="Could not save settings">
          {saveError}
        </StatusBanner>
      ) : null}
      {saved ? (
        <StatusBanner variant="positive" title="Settings saved">
          Cash target, limits, accounts, recurring bills, and sinking funds are
          updated.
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
