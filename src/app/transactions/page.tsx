"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  SelectInput,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";
import type { EffectiveLine } from "@/lib/ledger";
import type { TransactionKind } from "@/db/schema";
import { apiFetch } from "@/lib/api-fetch";

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

function TransactionsPageInner() {
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<EffectiveLine[]>([]);
  const [search, setSearch] = useState("");
  const [bucket, setBucket] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false);
  const [overriddenOnly, setOverriddenOnly] = useState(false);
  const [oneOffOnly, setOneOffOnly] = useState(false);
  const [selected, setSelected] = useState<EffectiveLine | null>(null);
  const [master, setMaster] = useState<{
    merchantRaw: string;
    descriptionRaw: string;
    amountUsdCents: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rulePattern, setRulePattern] = useState("");
  const [ruleMatchField, setRuleMatchField] = useState<
    "merchant" | "description"
  >("merchant");
  const [rulePriority, setRulePriority] = useState(50);
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleMessage, setRuleMessage] = useState<{
    variant: "success" | "error";
    text: string;
  } | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sd = searchParams.get("startDate");
    const ed = searchParams.get("endDate");
    const b = searchParams.get("bucket");
    if (sd) setStartDate(sd);
    if (ed) setEndDate(ed);
    if (b) setBucket(b);
    if (searchParams.get("uncategorizedOnly") === "1") {
      setUncategorizedOnly(true);
    }
  }, [searchParams]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (bucket) params.set("bucket", bucket);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (uncategorizedOnly) params.set("uncategorizedOnly", "1");
      if (overriddenOnly) params.set("overriddenOnly", "1");
      if (oneOffOnly) params.set("oneOffOnly", "1");
      const res = await apiFetch(`/api/transactions?${params}`);
      if (!res.ok) {
        throw new Error("Could not load transactions.");
      }
      const data = await res.json();
      setRows(data.transactions ?? []);
    } catch (err) {
      setRows([]);
      setError(
        err instanceof Error ? err.message : "Could not load transactions.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    search,
    bucket,
    startDate,
    endDate,
    uncategorizedOnly,
    overriddenOnly,
    oneOffOnly,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectRow = async (row: EffectiveLine) => {
    setSelected(row);
    setRuleMessage(null);
    const res = await apiFetch(`/api/transactions/${row.masterId}`);
    if (res.ok) {
      const data = await res.json();
      setMaster(data.master);
      setRulePattern((data.master?.merchantRaw ?? row.merchantRaw).toLowerCase());
      setRuleMatchField("merchant");
      setRulePriority(50);
    }
  };

  const patch = async (updates: Record<string, unknown>) => {
    if (!selected) return;
    await apiFetch(`/api/transactions/${selected.masterId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    await load();
    selectRow({ ...selected, ...updates } as EffectiveLine);
  };

  const resetMaster = async () => {
    if (!selected) return;
    await apiFetch(`/api/transactions/${selected.masterId}`, { method: "DELETE" });
    setSelected(null);
    setMaster(null);
    load();
  };

  const saveAsRule = async () => {
    if (!selected) return;
    setRuleSaving(true);
    setRuleMessage(null);
    try {
      const res = await apiFetch(
        `/api/transactions/${selected.masterId}/rule`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pattern: rulePattern,
            matchField: ruleMatchField,
            bucket: selected.bucket,
            kind: selected.kind,
            priority: rulePriority,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "Could not save rule."
        );
      }
      setRuleMessage({
        variant: "success",
        text: "Rule saved. It applies on the next ledger read for matching imports (overrides still win).",
      });
    } catch (err) {
      setRuleMessage({
        variant: "error",
        text:
          err instanceof Error ? err.message : "Could not save rule.",
      });
    } finally {
      setRuleSaving(false);
    }
  };

  const activateRow = (row: EffectiveLine) => {
    void selectRow(row);
  };

  useEffect(() => {
    if (!selected) return;
    editorRef.current?.scrollIntoView({ block: "start" });
  }, [selected]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Transactions workbench"
        subtitle="Edits apply to the override layer only — master import data stays immutable."
      />

      {loading ? (
        <LoadingState label="Loading transactions…" />
      ) : error ? (
        <ErrorState
          title="Could not load transactions"
          message={error}
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      ) : (
        <>
          <Card as="section" variant="page">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Search merchant or notes">
                <TextInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field label="Bucket filter">
                <TextInput
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value)}
                  autoComplete="off"
                />
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-4">
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={uncategorizedOnly}
                  onChange={(e) => setUncategorizedOnly(e.target.checked)}
                />
                Uncategorized
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={overriddenOnly}
                  onChange={(e) => setOverriddenOnly(e.target.checked)}
                />
                Adjusted only
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={oneOffOnly}
                  onChange={(e) => setOneOffOnly(e.target.checked)}
                />
                One-off
              </label>
            </div>
          </Card>

          {rows.length === 0 ? (
            <EmptyState
              title="No transactions match"
              description="Try a different search or filter, or import transactions to fill the ledger."
            />
          ) : (
            <Card as="section" variant="page" className="overflow-x-auto">
              <p className="mb-3 text-xs text-ink-muted sm:hidden">
                Swipe sideways to see account, bucket, kind, and amount.
              </p>
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-surface text-ink-muted">
                  <tr>
                    <th scope="col" className="px-3 py-3">
                      Date
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Merchant
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Account
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Bucket
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Kind
                    </th>
                    <th scope="col" className="px-3 py-3 text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const isSelected =
                      selected?.masterId === r.masterId &&
                      selected?.splitId === r.splitId;
                    return (
                      <tr
                        key={`${r.masterId}-${r.splitId}`}
                        tabIndex={0}
                        aria-selected={isSelected}
                        className={`cursor-pointer border-b border-slate-100 hover:bg-surface focus-visible:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                          isSelected ? "bg-surface" : ""
                        }`}
                        onClick={() => activateRow(r)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            activateRow(r);
                          }
                        }}
                      >
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                          {r.date}
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex flex-wrap items-center gap-2">
                            {r.merchantDisplay}
                            {(r.hasOverride || r.hasSplits) && (
                              <Badge variant="warning">adjusted</Badge>
                            )}
                            {r.oneOff && <Badge variant="neutral">one-off</Badge>}
                          </span>
                        </td>
                        <td className="px-3 py-3">{r.account}</td>
                        <td className="px-3 py-3">{r.bucket}</td>
                        <td className="px-3 py-3">{r.kind}</td>
                        <td className="px-3 py-3 text-right font-medium tabular-nums">
                          {formatUsd(r.amountUsdCents)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}

          {selected && (
            <div ref={editorRef}>
              <Card as="section" variant="page">
              <h2 className="text-lg font-semibold">Edit override</h2>
              {master && (
                <p className="mt-1 text-xs tabular-nums text-ink-muted">
                  Master: {master.merchantRaw} · {master.descriptionRaw} ·{" "}
                  {formatUsd(master.amountUsdCents)}
                </p>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Bucket">
                  <TextInput
                    value={selected.bucket}
                    onChange={(e) =>
                      setSelected({ ...selected, bucket: e.target.value })
                    }
                    onBlur={() => patch({ bucket: selected.bucket })}
                  />
                </Field>
                <Field label="Kind">
                  <SelectInput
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
                  </SelectInput>
                </Field>
                <Field label="Display name" className="sm:col-span-2">
                  <TextInput
                    value={selected.merchantDisplay}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        merchantDisplay: e.target.value,
                      })
                    }
                    onBlur={() =>
                      patch({ merchantDisplay: selected.merchantDisplay })
                    }
                  />
                </Field>
                <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0"
                    checked={selected.oneOff}
                    onChange={(e) => {
                      setSelected({ ...selected, oneOff: e.target.checked });
                      patch({ oneOff: e.target.checked });
                    }}
                  />
                  One-off expense
                </label>
              </div>

              <div className="mt-6 border-t border-slate-200 pt-6">
                <h3 className="text-base font-semibold text-ink">Save as rule</h3>
                <p className="mt-1 text-sm text-ink-muted">
                  Uses the bucket and kind above. Matching is plain{" "}
                  <span className="font-medium text-ink">contains</span> only — no
                  regex. Does not bulk-rewrite past transactions.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Contains"
                    helper="Substring in merchant or description"
                  >
                    <TextInput
                      value={rulePattern}
                      onChange={(e) => setRulePattern(e.target.value)}
                      autoComplete="off"
                    />
                  </Field>
                  <Field label="Match field">
                    <SelectInput
                      value={ruleMatchField}
                      onChange={(e) =>
                        setRuleMatchField(
                          e.target.value as "merchant" | "description"
                        )
                      }
                    >
                      <option value="merchant">Merchant</option>
                      <option value="description">Description</option>
                    </SelectInput>
                  </Field>
                  <Field label="Priority" helper="Lower numbers run first">
                    <TextInput
                      type="number"
                      inputMode="numeric"
                      className="tabular-nums"
                      value={rulePriority}
                      onChange={(e) =>
                        setRulePriority(Number(e.target.value))
                      }
                    />
                  </Field>
                </div>
                {ruleMessage && (
                  <div className="mt-4">
                    <StatusBanner
                      variant={
                        ruleMessage.variant === "success"
                          ? "positive"
                          : "destructive"
                      }
                      title={
                        ruleMessage.variant === "success"
                          ? "Rule saved"
                          : "Could not save rule"
                      }
                    >
                      {ruleMessage.text}
                    </StatusBanner>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() => void saveAsRule()}
                    disabled={ruleSaving}
                  >
                    {ruleSaving ? "Saving…" : "Save as rule"}
                  </Button>
                  <Link
                    href="/rules"
                    className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-ink-muted hover:bg-surface sm:min-h-[36px]"
                  >
                    View all rules
                  </Link>
                  <Button type="button" variant="secondary" onClick={resetMaster}>
                    Reset to master
                  </Button>
                </div>
              </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <PageHeader title="Transactions" />
          <LoadingState label="Loading transactions…" />
        </div>
      }
    >
      <TransactionsPageInner />
    </Suspense>
  );
}
