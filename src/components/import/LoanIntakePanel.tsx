"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormField, inputClassName } from "@/components/import/FormField";
import { parseUsdToCents } from "@/lib/money";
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

export function LoanIntakePanel({ editingId }: { editingId?: number | null }) {
  const router = useRouter();
  const [bills, setBills] = useState<RecurringBill[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const loadBills = useCallback(async () => {
    const res = await fetch("/api/loans");
    const data = await res.json();
    setBills(data.recurringBills ?? []);
    return data.loans as LoanSnapshot[];
  }, []);

  useEffect(() => {
    loadBills().then((loans) => {
      if (!editingId) return;
      const loan = loans.find((l) => l.id === editingId);
      if (!loan) return;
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
    });
  }, [editingId, loadBills]);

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
      router.push("/loans");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-4">
      <p className="text-sm text-ink-muted">
        Set up a loan once; track balances and interest on the{" "}
        <Link href="/loans" className="font-medium text-ink underline">
          Loans
        </Link>{" "}
        page.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Loan name" hint="e.g. Family SUV">
          <input
            required
            className={inputClassName}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </FormField>
        <FormField label="Lender" hint="Bank or servicer">
          <input
            className={inputClassName}
            value={form.lender}
            onChange={(e) => setForm({ ...form, lender: e.target.value })}
          />
        </FormField>
        <FormField
          label="Original principal"
          hint="Starting balance when the loan began"
        >
          <input
            required
            className={inputClassName}
            value={form.originalPrincipal}
            onChange={(e) =>
              setForm({ ...form, originalPrincipal: e.target.value })
            }
          />
        </FormField>
        <FormField
          label="Current balance"
          hint="What you still owe today"
        >
          <input
            required
            className={inputClassName}
            value={form.currentBalance}
            onChange={(e) =>
              setForm({ ...form, currentBalance: e.target.value })
            }
          />
        </FormField>
        <FormField label="APR %" hint="6.5 means 6.5%">
          <input
            required
            className={inputClassName}
            value={form.aprPercent}
            onChange={(e) =>
              setForm({ ...form, aprPercent: e.target.value })
            }
          />
        </FormField>
        <FormField label="Monthly payment" hint="P&amp;I payment">
          <input
            required
            className={inputClassName}
            value={form.monthlyPayment}
            onChange={(e) =>
              setForm({ ...form, monthlyPayment: e.target.value })
            }
          />
        </FormField>
        <FormField label="Term (months)">
          <input
            required
            type="number"
            className={inputClassName}
            value={form.termMonths}
            onChange={(e) =>
              setForm({ ...form, termMonths: e.target.value })
            }
          />
        </FormField>
        <FormField label="Origination date">
          <input
            required
            type="date"
            className={inputClassName}
            value={form.originationDate}
            onChange={(e) =>
              setForm({ ...form, originationDate: e.target.value })
            }
          />
        </FormField>
        <FormField
          label="Interest paid before tracking"
          hint="Historical interest not in your CSV"
        >
          <input
            className={inputClassName}
            value={form.interestPaidPrior}
            onChange={(e) =>
              setForm({ ...form, interestPaidPrior: e.target.value })
            }
          />
        </FormField>
        <FormField
          label="Payment bucket"
          hint="Transaction category for payments"
        >
          <input
            required
            className={inputClassName}
            value={form.paymentBucket}
            onChange={(e) =>
              setForm({ ...form, paymentBucket: e.target.value })
            }
          />
        </FormField>
        <FormField label="Link recurring bill" hint="Optional">
          <select
            className={inputClassName}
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
        </FormField>
      </div>
      <FormField label="Notes">
        <textarea
          className={`${inputClassName} min-h-[64px]`}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </FormField>
      {error && <p className="text-sm text-health-red">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="rounded-lg bg-ink px-4 py-2 text-sm text-white"
        >
          {editingId ? "Save loan" : "Add loan"}
        </button>
        <Link
          href="/loans"
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}