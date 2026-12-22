"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsd, parseUsdToCents } from "@/lib/money";
import { HealthBadge } from "@/components/HealthBadge";
import type { LoanSnapshot } from "@/lib/loans";

type RecurringBill = {
  id: number;
  name: string;
  bucket: string;
  expectedAmountCents: number;
  expectedDayOfMonth: number;
};

const EMPTY_FORM = {
  name: "",
  lender: "",
  originalPrincipal: "",
  currentBalance: "",
  aprPercent: "",
  monthlyPayment: "",
  termMonths: "60",
  originationDate: "",
  interestPaidPrior: "0",
  paymentBucket: "",
  recurringBillId: "",
  notes: "",
};

function bpsFromPercent(p: string): number {
  return Math.round(Number(p) * 100);
}

function formatApr(bps: number): string {
  return (bps / 100).toFixed(2);
}

export default function LoansPage() {
  const [loans, setLoans] = useState<LoanSnapshot[]>([]);
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/loans");
    const data = await res.json();
    setLoans(data.loans ?? []);
    setBills(data.recurringBills ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        lender: form.lender.trim() || null,
        originalPrincipalCents: parseUsdToCents(form.originalPrincipal),
        currentBalanceCents: parseUsdToCents(form.currentBalance),
        annualRateBps: bpsFromPercent(form.aprPercent),
        monthlyPaymentCents: parseUsdToCents(form.monthlyPayment),
        termMonths: Number(form.termMonths),
        originationDate: form.originationDate,
        interestPaidPriorCents: parseUsdToCents(form.interestPaidPrior || "0"),
        paymentBucket: form.paymentBucket.trim(),
        recurringBillId: form.recurringBillId
          ? Number(form.recurringBillId)
          : null,
        notes: form.notes.trim() || null,
      };

      const res = await fetch(
        editingId ? `/api/loans/${editingId}` : "/api/loans",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Save failed");
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  const startEdit = (loan: LoanSnapshot) => {
    setEditingId(loan.id);
    setForm({
      name: loan.name,
      lender: loan.lender ?? "",
      originalPrincipal: String(loan.originalPrincipalCents / 100),
      currentBalance: String(loan.currentBalanceCents / 100),
      aprPercent: formatApr(loan.annualRateBps),
      monthlyPayment: String(loan.monthlyPaymentCents / 100),
      termMonths: String(loan.termMonths),
      originationDate: loan.originationDate,
      interestPaidPrior: String(loan.interestPaidPriorCents / 100),
      paymentBucket: loan.paymentBucket,
      recurringBillId: loan.recurringBillId
        ? String(loan.recurringBillId)
        : "",
      notes: loan.notes ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onBillLink = (billId: string) => {
    const bill = bills.find((b) => b.id === Number(billId));
    setForm((f) => ({
      ...f,
      recurringBillId: billId,
      paymentBucket: bill ? bill.bucket : f.paymentBucket,
      monthlyPayment: bill
        ? String(bill.expectedAmountCents / 100)
        : f.monthlyPayment,
    }));
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold">Loans</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Manual intake ties each loan to a transaction bucket (and optional recurring bill).
          Interest metrics combine your prior history with matched payments in the ledger.
        </p>
      </div>

      <form
        onSubmit={submit}
        className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-slate-200"
      >
        <h3 className="font-medium">
          {editingId ? "Update loan" : "Loan intake form"}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Loan name" hint="e.g. Family SUV">
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Lender" hint="Bank or servicer">
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.lender}
              onChange={(e) => setForm({ ...form, lender: e.target.value })}
            />
          </Field>
          <Field label="Original principal" hint="Starting balance when the loan began">
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.originalPrincipal}
              onChange={(e) =>
                setForm({ ...form, originalPrincipal: e.target.value })
              }
            />
          </Field>
          <Field label="Current balance" hint="What you still owe today (manual is OK)">
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.currentBalance}
              onChange={(e) =>
                setForm({ ...form, currentBalance: e.target.value })
              }
            />
          </Field>
          <Field label="APR %" hint="Annual rate — 6.5 means 6.5%">
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.aprPercent}
              onChange={(e) =>
                setForm({ ...form, aprPercent: e.target.value })
              }
            />
          </Field>
          <Field label="Monthly payment" hint="Required P&amp;I payment">
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.monthlyPayment}
              onChange={(e) =>
                setForm({ ...form, monthlyPayment: e.target.value })
              }
            />
          </Field>
          <Field label="Term (months)" hint="Original loan length">
            <input
              required
              type="number"
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.termMonths}
              onChange={(e) =>
                setForm({ ...form, termMonths: e.target.value })
              }
            />
          </Field>
          <Field label="Origination date" hint="YYYY-MM-DD">
            <input
              required
              type="date"
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.originationDate}
              onChange={(e) =>
                setForm({ ...form, originationDate: e.target.value })
              }
            />
          </Field>
          <Field
            label="Interest paid before tracking"
            hint="Historical interest you already paid (not in CSV)"
          >
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.interestPaidPrior}
              onChange={(e) =>
                setForm({ ...form, interestPaidPrior: e.target.value })
              }
            />
          </Field>
          <Field
            label="Payment bucket"
            hint="Category name on transactions — must match imports"
          >
            <input
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.paymentBucket}
              onChange={(e) =>
                setForm({ ...form, paymentBucket: e.target.value })
              }
            />
          </Field>
          <Field label="Link recurring bill" hint="Optional — syncs bucket &amp; amount">
            <select
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.recurringBillId}
              onChange={(e) => onBillLink(e.target.value)}
            >
              <option value="">None</option>
              {bills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.bucket})
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="block text-sm">
          Notes
          <textarea
            className="mt-1 min-h-[64px] w-full rounded-lg border border-slate-200 px-3 py-2"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </label>
        {error && <p className="text-sm text-health-red">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
          >
            {editingId ? "Save changes" : "Add loan"}
          </button>
          {editingId && (
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
            >
              Cancel edit
            </button>
          )}
          {saved && (
            <span className="self-center text-sm text-health-green">Saved</span>
          )}
        </div>
      </form>

      <section className="grid gap-4 md:grid-cols-2">
        {loans.map((loan) => (
          <LoanCard
            key={loan.id}
            loan={loan}
            onEdit={() => startEdit(loan)}
            onRefreshBalance={async () => {
              const modeled = loan.modeledEndingBalanceCents;
              await fetch(`/api/loans/${loan.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentBalanceCents: modeled }),
              });
              load();
            }}
          />
        ))}
        {loans.length === 0 && (
          <p className="text-sm text-ink-muted">
            No loans yet — use the intake form above.
          </p>
        )}
      </section>
    </div>
  );
}

function LoanCard({
  loan,
  onEdit,
  onRefreshBalance,
}: {
  loan: LoanSnapshot;
  onEdit: () => void;
  onRefreshBalance: () => void;
}) {
  const drift = Math.abs(loan.balanceDriftCents);
  const driftRed = drift > 5000;

  return (
    <article className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{loan.name}</h3>
          {loan.lender && (
            <p className="text-sm text-ink-muted">{loan.lender}</p>
          )}
        </div>
        <HealthBadge
          health={driftRed ? "red" : "green"}
          label={driftRed ? "Balance check" : "Tracking"}
        />
      </div>

      <p className="mt-3 text-2xl font-semibold">
        {formatUsd(loan.currentBalanceCents)}{" "}
        <span className="text-sm font-normal text-ink-muted">balance</span>
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        {formatApr(loan.annualRateBps)}% APR · {formatUsd(loan.monthlyPaymentCents)}
        /mo · bucket{" "}
        <span className="font-medium text-ink">{loan.paymentBucket}</span>
        {loan.recurringBillName && (
          <> · bill: {loan.recurringBillName}</>
        )}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <Stat label="Interest paid (to date)" value={formatUsd(loan.interestPaidToDateCents)} />
        <Stat label="Interest paid (YTD)" value={formatUsd(loan.interestPaidYtdCents)} />
        <Stat label="Lifetime interest (est.)" value={formatUsd(loan.lifetimeInterestCents)} />
        <Stat
          label="Remaining interest if you continue"
          value={formatUsd(loan.remainingInterestIfContinueCents)}
        />
        <Stat
          label="Interest saved if paid off today"
          value={formatUsd(loan.interestSavingsPayoffTodayCents)}
        />
        <Stat
          label="Projected payoff"
          value={loan.projectedPayoffDate ?? "—"}
        />
      </dl>

      <p className="mt-3 text-xs text-ink-muted">
        {loan.paymentsMatched} payment(s) matched in ledger.
        {driftRed && (
          <>
            {" "}
            Modeled balance {formatUsd(loan.modeledEndingBalanceCents)} differs
            by {formatUsd(loan.balanceDriftCents)} — update manual balance if your
            statement differs.
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        >
          Edit
        </button>
        {driftRed && (
          <button
            type="button"
            onClick={onRefreshBalance}
            className="rounded-lg bg-surface px-3 py-1.5 text-sm"
          >
            Use modeled balance
          </button>
        )}
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-ink">{label}</span>
      <span className="mt-0.5 block text-xs text-ink-muted">{hint}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}