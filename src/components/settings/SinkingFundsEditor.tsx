"use client";

import {
  Button,
  Card,
  EmptyState,
  Field,
  TextInput,
} from "@/components/ui";
import { formatUsd } from "@/lib/money";

export type SinkingFundRow = {
  id?: number;
  name: string;
  bucket: string;
  monthlyReserveCents: number;
};

type Props = {
  funds: SinkingFundRow[];
  onChange: (funds: SinkingFundRow[]) => void;
  onRemoveAt?: (index: number) => void;
};

function newFund(): SinkingFundRow {
  return {
    name: "",
    bucket: "",
    monthlyReserveCents: 0,
  };
}

export function SinkingFundsEditor({ funds, onChange, onRemoveAt }: Props) {
  const update = (index: number, patch: Partial<SinkingFundRow>) => {
    const next = [...funds];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  };

  const remove = (index: number) => {
    if (onRemoveAt) {
      onRemoveAt(index);
      return;
    }
    onChange(funds.filter((_, i) => i !== index));
  };

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Sinking funds</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Money you set aside monthly for irregular but expected costs (maintenance,
        insurance renewals, gifts).
      </p>
      {funds.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No sinking funds"
            description="Add a reserve fund with a monthly contribution and bucket."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onChange([newFund()])}
              >
                Add sinking fund
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {funds.map((fund, idx) => (
            <li key={fund.id ?? `new-${idx}`}>
              <Card variant="compact" className="bg-surface">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name">
                    <TextInput
                      value={fund.name}
                      onChange={(e) => update(idx, { name: e.target.value })}
                      placeholder="Home maintenance reserve"
                    />
                  </Field>
                  <Field label="Bucket">
                    <TextInput
                      value={fund.bucket}
                      onChange={(e) => update(idx, { bucket: e.target.value })}
                      placeholder="Home Maintenance"
                    />
                  </Field>
                  <Field
                    label="Monthly reserve"
                    helper="Amount to budget each month"
                    className="sm:col-span-2"
                  >
                    <TextInput
                      type="number"
                      inputMode="decimal"
                      className="tabular-nums"
                      min={0}
                      step={0.01}
                      value={fund.monthlyReserveCents / 100}
                      onChange={(e) =>
                        update(idx, {
                          monthlyReserveCents: Math.round(
                            Number(e.target.value) * 100
                          ),
                        })
                      }
                    />
                  </Field>
                </div>
                {fund.name ? (
                  <p className="mt-2 text-xs text-ink-muted">
                    Preview: Reserve {formatUsd(fund.monthlyReserveCents)}/mo ·{" "}
                    {fund.bucket || "—"}
                  </p>
                ) : null}
                <div className="mt-3">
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
      {funds.length > 0 ? (
        <div className="mt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onChange([...funds, newFund()])}
          >
            Add another fund
          </Button>
        </div>
      ) : null}
    </section>
  );
}