"use client";

import { useEffect, useState } from "react";
import {
  Button,
  Field,
  LoadingState,
  SelectInput,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import type { TransactionKind } from "@/db/schema";
import { apiFetch } from "@/lib/api-fetch";

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

const textareaClassName =
  "w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function SingleTransactionPanel() {
  const [accountOptions, setAccountOptions] = useState<string[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [form, setForm] = useState({
    date: "",
    account: "",
    merchantRaw: "",
    descriptionRaw: "",
    amount: "",
    bucket: "",
    kind: "expense" as TransactionKind,
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/accounts");
        if (!res.ok) throw new Error("Could not load accounts");
        const data = (await res.json()) as {
          accounts: { name: string }[];
        };
        if (cancelled) return;
        const names = data.accounts.map((a) => a.name);
        setAccountOptions(names);
        setForm((prev) => ({
          ...prev,
          account: prev.account || names[0] || "",
        }));
      } catch {
        if (!cancelled) setError("Could not load accounts. Add them in Settings.");
      } finally {
        if (!cancelled) setAccountsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedId(null);
    const res = await apiFetch("/api/import/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        bucket: form.bucket || null,
        notes: form.notes || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not save");
      return;
    }
    setSavedId(data.id);
    setForm({
      date: form.date,
      account: form.account,
      merchantRaw: "",
      descriptionRaw: "",
      amount: "",
      bucket: form.bucket,
      kind: form.kind,
      notes: "",
    });
  };

  if (accountsLoading) {
    return <LoadingState label="Loading accounts…" />;
  }

  if (accountOptions.length === 0) {
    return (
      <StatusBanner variant="destructive" title="No accounts configured">
        Add at least one account under Settings before entering transactions.
      </StatusBanner>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-ink-muted">
        Accounting-style amounts:{" "}
        <strong>expenses positive</strong> (debit),{" "}
        <strong>income negative</strong> (credit). We flip to ledger storage
        automatically.
      </p>
      <Field label="Date" helper="YYYY-MM-DD">
        <TextInput
          required
          type="date"
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />
      </Field>
      <Field label="Account">
        <SelectInput
          value={form.account}
          onChange={(e) => setForm({ ...form, account: e.target.value })}
        >
          {accountOptions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Merchant" helper="Payee name">
        <TextInput
          required
          value={form.merchantRaw}
          onChange={(e) => setForm({ ...form, merchantRaw: e.target.value })}
        />
      </Field>
      <Field label="Description" helper="Optional memo">
        <TextInput
          value={form.descriptionRaw}
          onChange={(e) =>
            setForm({ ...form, descriptionRaw: e.target.value })
          }
        />
      </Field>
      <Field label="Amount" helper="Expense: 42.50 · Paycheck: -4850.00">
        <TextInput
          required
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bucket" helper="Optional category override">
          <TextInput
            value={form.bucket}
            onChange={(e) => setForm({ ...form, bucket: e.target.value })}
          />
        </Field>
        <Field label="Kind">
          <SelectInput
            value={form.kind}
            onChange={(e) =>
              setForm({ ...form, kind: e.target.value as TransactionKind })
            }
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <Field label="Notes" helper="Stored on override layer">
        <textarea
          className={`${textareaClassName} min-h-[72px]`}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </Field>
      {error ? (
        <StatusBanner variant="destructive" title="Could not save">
          {error}
        </StatusBanner>
      ) : null}
      {savedId ? (
        <StatusBanner variant="positive" title="Saved to master ledger">
          <a
            href="/transactions"
            className="font-medium text-ink underline"
          >
            Open workbench
          </a>
        </StatusBanner>
      ) : null}
      <Button type="submit">Add transaction</Button>
    </form>
  );
}