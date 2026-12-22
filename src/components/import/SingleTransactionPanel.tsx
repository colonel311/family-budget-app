"use client";

import { useState } from "react";
import { FormField, inputClassName } from "@/components/import/FormField";
import type { TransactionKind } from "@/db/schema";

const KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

const ACCOUNTS = ["Chase Checking", "Chase Sapphire", "Ally Savings"];

export function SingleTransactionPanel() {
  const [form, setForm] = useState({
    date: "",
    account: ACCOUNTS[0],
    merchantRaw: "",
    descriptionRaw: "",
    amount: "",
    bucket: "",
    kind: "expense" as TransactionKind,
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedId(null);
    const res = await fetch("/api/import/single", {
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

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <p className="text-sm text-ink-muted">
        Accounting-style amounts:{" "}
        <strong>expenses positive</strong> (debit),{" "}
        <strong>income negative</strong> (credit). We flip to ledger storage
        automatically.
      </p>
      <FormField label="Date" hint="YYYY-MM-DD">
        <input
          required
          type="date"
          className={inputClassName}
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />
      </FormField>
      <FormField label="Account">
        <select
          className={inputClassName}
          value={form.account}
          onChange={(e) => setForm({ ...form, account: e.target.value })}
        >
          {ACCOUNTS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Merchant" hint="Payee name">
        <input
          required
          className={inputClassName}
          value={form.merchantRaw}
          onChange={(e) => setForm({ ...form, merchantRaw: e.target.value })}
        />
      </FormField>
      <FormField label="Description" hint="Optional memo">
        <input
          className={inputClassName}
          value={form.descriptionRaw}
          onChange={(e) =>
            setForm({ ...form, descriptionRaw: e.target.value })
          }
        />
      </FormField>
      <FormField label="Amount" hint="Expense: 42.50 · Paycheck: -4850.00">
        <input
          required
          className={inputClassName}
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Bucket" hint="Optional category override">
          <input
            className={inputClassName}
            value={form.bucket}
            onChange={(e) => setForm({ ...form, bucket: e.target.value })}
          />
        </FormField>
        <FormField label="Kind">
          <select
            className={inputClassName}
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
          </select>
        </FormField>
      </div>
      <FormField label="Notes" hint="Stored on override layer">
        <textarea
          className={`${inputClassName} min-h-[72px]`}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </FormField>
      {error && <p className="text-sm text-health-red">{error}</p>}
      {savedId && (
        <p className="text-sm text-health-green">
          Saved to master ledger.{" "}
          <a href="/transactions" className="underline">
            Open workbench
          </a>
        </p>
      )}
      <button
        type="submit"
        className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
      >
        Add transaction
      </button>
    </form>
  );
}