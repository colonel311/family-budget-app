"use client";

import {
  Button,
  Card,
  EmptyState,
  Field,
  TextInput,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";

export type RecurringBillRow = {
  /** Present for persisted rows; omitted for newly added rows until save. */
  id?: number;
  name: string;
  bucket: string;
  expectedAmountCents: number;
  expectedDayOfMonth: number;
};

type Props = {
  bills: RecurringBillRow[];
  onChange: (bills: RecurringBillRow[]) => void;
  /** When set, Remove delegates here (e.g. fixed→discretionary guardrail). */
  onRemoveAt?: (index: number) => void;
};

function newBill(): RecurringBillRow {
  return {
    name: "",
    bucket: "",
    expectedAmountCents: 0,
    expectedDayOfMonth: 15,
  };
}

export function RecurringBillsEditor({ bills, onChange, onRemoveAt }: Props) {
  const update = (index: number, patch: Partial<RecurringBillRow>) => {
    const next = [...bills];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  };

  const remove = (index: number) => {
    if (onRemoveAt) {
      onRemoveAt(index);
      return;
    }
    onChange(bills.filter((_, i) => i !== index));
  };

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Recurring bills</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Committed expenses with an expected amount and due day each month. Loans
        can link to a bill without losing that link when you edit other bills.
      </p>
      {bills.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No recurring bills"
            description="Add bills for rent, utilities, subscriptions, and other fixed due dates."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onChange([newBill()])}
              >
                Add recurring bill
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {bills.map((bill, idx) => (
            <li key={bill.id ?? `new-${idx}`}>
              <Card variant="compact" className="bg-surface">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name" helper="Label shown on the dashboard">
                    <TextInput
                      value={bill.name}
                      onChange={(e) => update(idx, { name: e.target.value })}
                      placeholder="Internet (Comcast)"
                    />
                  </Field>
                  <Field
                    label="Bucket"
                    helper="Category used on transactions"
                  >
                    <TextInput
                      value={bill.bucket}
                      onChange={(e) => update(idx, { bucket: e.target.value })}
                      placeholder="Internet"
                    />
                  </Field>
                  <Field label="Expected amount" helper="Typical charge">
                    <TextInput
                      type="number"
                      inputMode="decimal"
                      className="tabular-nums"
                      min={0}
                      step={0.01}
                      value={bill.expectedAmountCents / 100}
                      onChange={(e) =>
                        update(idx, {
                          expectedAmountCents: Math.round(
                            Number(e.target.value) * 100
                          ),
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Due day of month"
                    helper="1–31; used for paid vs overdue"
                  >
                    <TextInput
                      type="number"
                      inputMode="numeric"
                      className="tabular-nums"
                      min={1}
                      max={31}
                      value={bill.expectedDayOfMonth}
                      onChange={(e) =>
                        update(idx, {
                          expectedDayOfMonth: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                </div>
                {bill.id ? (
                  <p className="mt-2 text-xs text-ink-muted">
                    Preview: {formatUsd(bill.expectedAmountCents)} on day{" "}
                    {bill.expectedDayOfMonth}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(idx)}
                  >
                    Remove
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {bills.length > 0 ? (
        <div className="mt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange([...bills, newBill()])}
          >
            Add another bill
          </Button>
        </div>
      ) : null}
    </section>
  );
}