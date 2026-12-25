"use client";

import Link from "next/link";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  MonthSwitcher,
  PageHeader,
  SelectInput,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";
import type { EffectiveLine } from "@/lib/ledger";
import type { TransactionKind } from "@/db/schema";
import { apiFetch } from "@/lib/api-fetch";
import {
  buildTransactionsSearchParams,
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  type TransactionsDateScope,
} from "@/lib/transactions-list-shared";
import {
  parseMtdMonthFromSearch,
  shiftMtdMonth,
} from "@/lib/mtd-navigation";
import type { MtdApiResponse } from "@/lib/mtd-api";

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

const KIND_FILTER_OPTIONS: { value: TransactionKind | ""; label: string }[] = [
  { value: "", label: "All kinds" },
  { value: "expense", label: "Spend (expense)" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
  { value: "cc_payment", label: "Credit card payment" },
  { value: "refund_offset", label: "Refund offset" },
];

type TransactionsListResponse = {
  transactions: EffectiveLine[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  scope: TransactionsDateScope;
  navAnchor?: MtdApiResponse["navAnchor"];
  error?: string;
};

function TransactionsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const bootstrapScope = useRef(false);

  const [rows, setRows] = useState<EffectiveLine[]>([]);
  const [listMeta, setListMeta] = useState({
    total: 0,
    offset: 0,
    limit: DEFAULT_TRANSACTIONS_PAGE_SIZE,
    hasMore: false,
  });
  const [scope, setScope] = useState<TransactionsDateScope | null>(null);
  const [navAnchor, setNavAnchor] = useState<MtdApiResponse["navAnchor"] | null>(
    null
  );
  const [accounts, setAccounts] = useState<{ name: string }[]>([]);
  const [searchDraft, setSearchDraft] = useState(
    () => searchParams.get("search") ?? ""
  );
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

  const filterValues = useMemo(
    () => ({
      account: searchParams.get("account") ?? "",
      bucket: searchParams.get("bucket") ?? "",
      kind: (searchParams.get("kind") ?? "") as TransactionKind | "",
      startDate: searchParams.get("startDate") ?? "",
      endDate: searchParams.get("endDate") ?? "",
      uncategorizedOnly: searchParams.get("uncategorizedOnly") === "1",
      overriddenOnly: searchParams.get("overriddenOnly") === "1",
      oneOffOnly: searchParams.get("oneOffOnly") === "1",
      offset: Number(searchParams.get("offset") ?? "0") || 0,
      limit:
        Number(searchParams.get("limit") ?? String(DEFAULT_TRANSACTIONS_PAGE_SIZE)) ||
        DEFAULT_TRANSACTIONS_PAGE_SIZE,
    }),
    [searchParams]
  );

  const replaceQuery = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      mutate(params);
      const qs = params.toString();
      router.replace(qs ? `/transactions?${qs}` : "/transactions");
    },
    [router, searchParams]
  );

  const applyListQuery = useCallback(
    (
      nextScope: TransactionsDateScope,
      nextFilters: {
        account: string;
        bucket: string;
        kind: TransactionKind | "";
        uncategorizedOnly: boolean;
        overriddenOnly: boolean;
        oneOffOnly: boolean;
        search: string;
      },
      paging: { offset: number; limit: number },
      useYearMonth: boolean
    ) => {
      const params = buildTransactionsSearchParams({
        scope: nextScope,
        filters: {
          account: nextFilters.account || undefined,
          bucket: nextFilters.bucket || undefined,
          kind: nextFilters.kind || undefined,
          uncategorizedOnly: nextFilters.uncategorizedOnly,
          overriddenOnly: nextFilters.overriddenOnly,
          oneOffOnly: nextFilters.oneOffOnly,
          search: nextFilters.search || undefined,
        },
        offset: paging.offset,
        limit: paging.limit,
        useYearMonth,
      });
      router.replace(`/transactions?${params.toString()}`);
    },
    [router]
  );

  useEffect(() => {
    setSearchDraft(searchParams.get("search") ?? "");
  }, [searchParams]);

  useEffect(() => {
    void apiFetch("/api/accounts")
      .then((res) => res.json())
      .then((data) => setAccounts(data.accounts ?? []))
      .catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const current = searchParams.get("search") ?? "";
      if (searchDraft === current) return;
      replaceQuery((params) => {
        if (searchDraft.trim()) params.set("search", searchDraft.trim());
        else params.delete("search");
        params.delete("offset");
      });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchDraft, replaceQuery, searchParams]);

  const load = useCallback(async () => {
    setError(null);
    if (hasInvalidMonthParams) {
      setRows([]);
      setLoading(false);
      setError(
        "The month in the address bar is invalid. Use a month between 1 and 12."
      );
      return;
    }
    try {
      const qs = searchParams.toString();
      const res = await apiFetch(
        qs ? `/api/transactions?${qs}` : "/api/transactions"
      );
      const data = (await res.json()) as TransactionsListResponse;
      if (!res.ok) {
        throw new Error(data.error ?? "Could not load transactions.");
      }
      setRows(data.transactions ?? []);
      setListMeta({
        total: data.total ?? 0,
        offset: data.offset ?? 0,
        limit: data.limit ?? DEFAULT_TRANSACTIONS_PAGE_SIZE,
        hasMore: Boolean(data.hasMore),
      });
      setScope(data.scope ?? null);

      const hasScopeInUrl =
        searchParams.has("startDate") ||
        searchParams.has("endDate") ||
        searchParams.has("year") ||
        searchParams.has("month");
      if (!hasScopeInUrl && data.scope && !bootstrapScope.current) {
        bootstrapScope.current = true;
        applyListQuery(
          data.scope,
          {
            account: filterValues.account,
            bucket: filterValues.bucket,
            kind: filterValues.kind,
            uncategorizedOnly: filterValues.uncategorizedOnly,
            overriddenOnly: filterValues.overriddenOnly,
            oneOffOnly: filterValues.oneOffOnly,
            search: searchDraft,
          },
          { offset: 0, limit: filterValues.limit },
          true
        );
      }

      const mtdRes = await apiFetch("/api/mtd");
      if (mtdRes.ok) {
        const snap = (await mtdRes.json()) as MtdApiResponse;
        setNavAnchor(snap.navAnchor);
      }
    } catch (err) {
      setRows([]);
      setError(
        err instanceof Error ? err.message : "Could not load transactions.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    applyListQuery,
    filterValues,
    hasInvalidMonthParams,
    searchDraft,
    searchParams,
  ]);

  useEffect(() => {
    setLoading(true);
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

  const displayScope = scope;
  const monthForSwitcher =
    urlMonth ??
    (displayScope
      ? { year: displayScope.year, month: displayScope.month }
      : null);

  const setMonthScope = (year: number, month: number) => {
    replaceQuery((params) => {
      params.delete("startDate");
      params.delete("endDate");
      params.set("year", String(year));
      params.set("month", String(month));
      params.delete("offset");
    });
  };

  const pageStart = listMeta.total === 0 ? 0 : listMeta.offset + 1;
  const pageEnd = Math.min(listMeta.offset + rows.length, listMeta.total);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Transactions workbench"
        subtitle="Edits apply to the override layer only — master import data stays immutable."
        actions={
          monthForSwitcher && navAnchor && !loading ? (
            <MonthSwitcher
              selected={monthForSwitcher}
              navAnchor={navAnchor}
              onPrevious={() => {
                const prev = shiftMtdMonth(
                  monthForSwitcher.year,
                  monthForSwitcher.month,
                  -1
                );
                setMonthScope(prev.year, prev.month);
              }}
              onNext={() => {
                const next = shiftMtdMonth(
                  monthForSwitcher.year,
                  monthForSwitcher.month,
                  1
                );
                setMonthScope(next.year, next.month);
              }}
              onResetToReference={() => {
                bootstrapScope.current = false;
                router.replace("/transactions");
              }}
            />
          ) : undefined
        }
      />

      {displayScope && !loading && (
        <p className="text-sm text-ink-muted">
          Showing {displayScope.startDate} through {displayScope.endDate}
          {listMeta.total > 0 &&
            ` · ${listMeta.total} line${listMeta.total === 1 ? "" : "s"}`}
        </p>
      )}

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
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Field label="Search merchant or notes">
                <TextInput
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field label="Account">
                <SelectInput
                  value={filterValues.account}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      const value = e.target.value;
                      if (value) params.set("account", value);
                      else params.delete("account");
                      params.delete("offset");
                    });
                  }}
                >
                  <option value="">All accounts</option>
                  {accounts.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Bucket">
                <TextInput
                  value={filterValues.bucket}
                  onChange={(e) => {
                    const value = e.target.value;
                    replaceQuery((params) => {
                      if (value.trim()) params.set("bucket", value.trim());
                      else params.delete("bucket");
                      params.delete("offset");
                    });
                  }}
                  autoComplete="off"
                />
              </Field>
              <Field label="Kind">
                <SelectInput
                  value={filterValues.kind}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      const value = e.target.value;
                      if (value) params.set("kind", value);
                      else params.delete("kind");
                      params.delete("offset");
                    });
                  }}
                >
                  {KIND_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Start date">
                <TextInput
                  type="date"
                  value={filterValues.startDate}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      const value = e.target.value;
                      if (value) {
                        params.set("startDate", value);
                        params.delete("year");
                        params.delete("month");
                      } else params.delete("startDate");
                      params.delete("offset");
                    });
                  }}
                />
              </Field>
              <Field label="End date">
                <TextInput
                  type="date"
                  value={filterValues.endDate}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      const value = e.target.value;
                      if (value) {
                        params.set("endDate", value);
                        params.delete("year");
                        params.delete("month");
                      } else params.delete("endDate");
                      params.delete("offset");
                    });
                  }}
                />
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-4">
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={filterValues.uncategorizedOnly}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      if (e.target.checked) params.set("uncategorizedOnly", "1");
                      else params.delete("uncategorizedOnly");
                      params.delete("offset");
                    });
                  }}
                />
                Uncategorized
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={filterValues.overriddenOnly}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      if (e.target.checked) params.set("overriddenOnly", "1");
                      else params.delete("overriddenOnly");
                      params.delete("offset");
                    });
                  }}
                />
                Adjusted only
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-sm sm:min-h-[36px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={filterValues.oneOffOnly}
                  onChange={(e) => {
                    replaceQuery((params) => {
                      if (e.target.checked) params.set("oneOffOnly", "1");
                      else params.delete("oneOffOnly");
                      params.delete("offset");
                    });
                  }}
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
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-sm text-ink-muted">
                  {listMeta.total > 0
                    ? `Showing ${pageStart}–${pageEnd} of ${listMeta.total}`
                    : "No rows"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={listMeta.offset <= 0}
                    onClick={() => {
                      replaceQuery((params) => {
                        const next = Math.max(
                          0,
                          listMeta.offset - listMeta.limit
                        );
                        if (next > 0) params.set("offset", String(next));
                        else params.delete("offset");
                      });
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!listMeta.hasMore}
                    onClick={() => {
                      replaceQuery((params) => {
                        params.set(
                          "offset",
                          String(listMeta.offset + listMeta.limit)
                        );
                      });
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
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