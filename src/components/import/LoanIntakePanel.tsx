"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  Field,
  SelectInput,
  StatusBanner,
  TextInput,
} from "@/components/ui";
import { parseUsdToCents } from "@/lib/money";
import type { LoanSnapshot } from "@/lib/loans";
import { apiFetch } from "@/lib/api-fetch";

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

const textareaClassName =
  "w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-ink min-h-[44px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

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
    const res = await apiFetch("/api/loans");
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

      const res = await apiFetch(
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
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-ink-muted">
        Set up a loan once; track balances and interest on the{" "}
        <Link href="/loans" className="font-medium text-ink underline">
          Loans
        </Link>{" "}
        page.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loan name" helper="e.g. Family SUV">
          <TextInput
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="Lender" helper="Bank or servicer">
          <TextInput
            value={form.lender}
            onChange={(e) => setForm({ ...form, lender: e.target.value })}
          />
        </Field>
        <Field
          label="Original principal"
          helper="Starting balance when the loan began"
        >
          <TextInput
            required
            value={form.originalPrincipal}
            onChange={(e) =>
              setForm({ ...form, originalPrincipal: e.target.value })
            }
          />
        </Field>
        <Field label="Current balance" helper="What you still owe today">
          <TextInput
            required
            value={form.currentBalance}
            onChange={(e) =>
              setForm({ ...form, currentBalance: e.target.value })
            }
          />
        </Field>
        <Field label="APR %" helper="6.5 means 6.5%">
          <TextInput
            required
            value={form.aprPercent}
            onChange={(e) => setForm({ ...form, aprPercent: e.target.value })}
          />
        </Field>
        <Field label="Monthly payment" helper="P&I payment">
          <TextInput
            required
            value={form.monthlyPayment}
            onChange={(e) =>
              setForm({ ...form, monthlyPayment: e.target.value })
            }
          />
        </Field>
        <Field label="Term (months)">
          <TextInput
            required
            type="number"
            value={form.termMonths}
            onChange={(e) => setForm({ ...form, termMonths: e.target.value })}
          />
        </Field>
        <Field label="Origination date">
          <TextInput
            required
            type="date"
            value={form.originationDate}
            onChange={(e) =>
              setForm({ ...form, originationDate: e.target.value })
            }
          />
        </Field>
        <Field
          label="Interest paid before tracking"
          helper="Historical interest not in your CSV"
        >
          <TextInput
            value={form.interestPaidPrior}
            onChange={(e) =>
              setForm({ ...form, interestPaidPrior: e.target.value })
            }
          />
        </Field>
        <Field
          label="Payment bucket"
          helper="Transaction category for payments"
        >
          <TextInput
            required
            value={form.paymentBucket}
            onChange={(e) =>
              setForm({ ...form, paymentBucket: e.target.value })
            }
          />
        </Field>
        <Field label="Link recurring bill" helper="Optional">
          <SelectInput
            value={form.recurringBillId}
            onChange={(e) => onBillLink(e.target.value)}
          >
            <option value="">None</option>
            {bills.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.bucket})
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <Field label="Notes">
        <textarea
          className={`${textareaClassName} min-h-[64px]`}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </Field>
      {error ? (
        <StatusBanner variant="destructive" title="Could not save loan">
          {error}
        </StatusBanner>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{editingId ? "Save loan" : "Add loan"}</Button>
        <Link
          href="/loans"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
