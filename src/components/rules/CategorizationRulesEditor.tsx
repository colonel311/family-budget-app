"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  SelectInput,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import type { TransactionKind } from "@/db/schema";
import { apiFetch } from "@/lib/api-fetch";

export type CategorizationRuleUiRow = {
  id: number;
  pattern: string;
  matchField: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority: number;
};

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

function newRuleDraft(): Omit<CategorizationRuleUiRow, "id"> {
  return {
    pattern: "",
    matchField: "merchant",
    bucket: "",
    kind: "expense",
    priority: 100,
  };
}

export function CategorizationRulesEditor() {
  const [rules, setRules] = useState<CategorizationRuleUiRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<CategorizationRuleUiRow, "id"> | null>(
    null
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch("/api/rules");
      if (!res.ok) throw new Error("Could not load rules.");
      const data = await res.json();
      setRules(data.rules ?? []);
    } catch (err) {
      setRules([]);
      setError(
        err instanceof Error ? err.message : "Could not load rules."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patchRule = async (
    id: number,
    patch: Partial<CategorizationRuleUiRow>
  ) => {
    setRowError(null);
    setSavedId(null);
    const res = await apiFetch(`/api/rules/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setRowError(
        typeof data.error === "string" ? data.error : "Could not save rule."
      );
      return;
    }
    const data = await res.json();
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...data.rule } : r))
    );
    setSavedId(id);
  };

  const deleteRule = async (id: number) => {
    setRowError(null);
    const res = await apiFetch(`/api/rules/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setRowError("Could not delete rule.");
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const saveDraft = async () => {
    if (!draft) return;
    setSavingDraft(true);
    setRowError(null);
    try {
      const res = await apiFetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          typeof data.error === "string" ? data.error : "Could not add rule."
        );
      }
      const data = await res.json();
      setRules((prev) => [...prev, data.rule]);
      setDraft(null);
      setSavedId(data.rule.id);
    } catch (err) {
      setRowError(
        err instanceof Error ? err.message : "Could not add rule."
      );
    } finally {
      setSavingDraft(false);
    }
  };

  const updateLocal = (id: number, patch: Partial<CategorizationRuleUiRow>) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  if (loading) {
    return <LoadingState label="Loading categorization rules…" />;
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load rules"
        message={error}
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-muted">
          Rules use plain{" "}
          <span className="font-medium text-ink">contains</span> matching on
          merchant or description text (case-insensitive). Lower priority numbers
          run first. New and edited rules apply to{" "}
          <span className="font-medium text-ink">future</span> ledger reads only —
          existing transaction overrides are not rewritten in bulk.
        </p>
      </div>

      {rowError && (
        <StatusBanner variant="destructive" title="Rule error">
          {rowError}
        </StatusBanner>
      )}
      {savedId !== null && !rowError && (
        <StatusBanner variant="positive" title="Saved">
          Categorization rule updated.
        </StatusBanner>
      )}

      {rules.length === 0 && !draft ? (
        <EmptyState
          title="No categorization rules yet"
          description="Save a rule from the Transactions workbench, or add one below."
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setDraft(newRuleDraft())}
            >
              Add rule
            </Button>
          }
        />
      ) : (
        <Card as="section" variant="page" className="overflow-x-auto">
          <p className="mb-3 text-xs text-ink-muted sm:hidden">
            Swipe sideways to see bucket, kind, and priority.
          </p>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-surface text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-3">
                  Contains
                </th>
                <th scope="col" className="px-3 py-3">
                  Match field
                </th>
                <th scope="col" className="px-3 py-3">
                  Bucket
                </th>
                <th scope="col" className="px-3 py-3">
                  Kind
                </th>
                <th scope="col" className="px-3 py-3">
                  Priority
                </th>
                <th scope="col" className="px-3 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr
                  key={rule.id}
                  className="border-b border-slate-100 align-top"
                >
                  <td className="px-3 py-3">
                    <TextInput
                      value={rule.pattern}
                      onChange={(e) =>
                        updateLocal(rule.id, { pattern: e.target.value })
                      }
                      onBlur={() =>
                        void patchRule(rule.id, { pattern: rule.pattern })
                      }
                      aria-label={`Pattern for rule ${rule.id}`}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <SelectInput
                      value={rule.matchField}
                      onChange={(e) => {
                        const matchField = e.target.value as
                          | "merchant"
                          | "description";
                        updateLocal(rule.id, { matchField });
                        void patchRule(rule.id, { matchField });
                      }}
                      aria-label={`Match field for rule ${rule.id}`}
                    >
                      <option value="merchant">Merchant</option>
                      <option value="description">Description</option>
                    </SelectInput>
                  </td>
                  <td className="px-3 py-3">
                    <TextInput
                      value={rule.bucket}
                      onChange={(e) =>
                        updateLocal(rule.id, { bucket: e.target.value })
                      }
                      onBlur={() =>
                        void patchRule(rule.id, { bucket: rule.bucket })
                      }
                      aria-label={`Bucket for rule ${rule.id}`}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <SelectInput
                      value={rule.kind}
                      onChange={(e) => {
                        const kind = e.target.value as TransactionKind;
                        updateLocal(rule.id, { kind });
                        void patchRule(rule.id, { kind });
                      }}
                      aria-label={`Kind for rule ${rule.id}`}
                    >
                      {KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </SelectInput>
                  </td>
                  <td className="px-3 py-3">
                    <TextInput
                      type="number"
                      inputMode="numeric"
                      className="tabular-nums"
                      value={rule.priority}
                      onChange={(e) =>
                        updateLocal(rule.id, {
                          priority: Number(e.target.value),
                        })
                      }
                      onBlur={() =>
                        void patchRule(rule.id, { priority: rule.priority })
                      }
                      aria-label={`Priority for rule ${rule.id}`}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void deleteRule(rule.id)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {draft ? (
        <Card variant="compact" className="bg-surface">
          <h3 className="text-base font-semibold text-ink">New rule</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Contains" helper="Substring to find">
              <TextInput
                value={draft.pattern}
                onChange={(e) =>
                  setDraft({ ...draft, pattern: e.target.value })
                }
                placeholder="costco"
                autoFocus
              />
            </Field>
            <Field label="Match field">
              <SelectInput
                value={draft.matchField}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    matchField: e.target.value as "merchant" | "description",
                  })
                }
              >
                <option value="merchant">Merchant</option>
                <option value="description">Description</option>
              </SelectInput>
            </Field>
            <Field label="Bucket">
              <TextInput
                value={draft.bucket}
                onChange={(e) =>
                  setDraft({ ...draft, bucket: e.target.value })
                }
              />
            </Field>
            <Field label="Kind">
              <SelectInput
                value={draft.kind}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    kind: e.target.value as TransactionKind,
                  })
                }
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Priority" helper="Lower runs first">
              <TextInput
                type="number"
                inputMode="numeric"
                className="tabular-nums"
                value={draft.priority}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    priority: Number(e.target.value),
                  })
                }
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void saveDraft()}
              disabled={savingDraft}
            >
              {savingDraft ? "Saving…" : "Save new rule"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
          </div>
        </Card>
      ) : (
        <Button
          type="button"
          variant="secondary"
          onClick={() => setDraft(newRuleDraft())}
        >
          Add rule
        </Button>
      )}
    </div>
  );
}