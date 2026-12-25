"use client";

import {
  Button,
  Card,
  EmptyState,
  Field,
  SelectInput,
  TextInput,
} from "@/components/ui";
import type { AccountType } from "@/db/schema";

export type AccountRow = {
  id?: number;
  name: string;
  type: AccountType;
};

const TYPE_LABELS: Record<AccountType, string> = {
  checking: "Checking (cash flow)",
  card: "Credit card",
  savings: "Savings / transfer",
};

type Props = {
  accounts: AccountRow[];
  onChange: (accounts: AccountRow[]) => void;
};

function newAccount(): AccountRow {
  return { name: "", type: "checking" };
}

export function AccountsEditor({ accounts, onChange }: Props) {
  const update = (index: number, patch: Partial<AccountRow>) => {
    const next = [...accounts];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  };

  const remove = (index: number) => {
    onChange(accounts.filter((_, i) => i !== index));
  };

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Accounts</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Names must match CSV imports. Checking drives cash-flow targets; savings
        rows default to transfers; cards default to expenses.
      </p>
      {accounts.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No accounts"
            description="Add at least one checking account for cash-flow tracking."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onChange([newAccount()])}
              >
                Add account
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {accounts.map((acct, idx) => (
            <li key={acct.id ?? `new-${idx}`}>
              <Card variant="compact" className="bg-surface">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name" helper="As it appears on bank exports">
                    <TextInput
                      value={acct.name}
                      onChange={(e) => update(idx, { name: e.target.value })}
                      placeholder="Chase Checking"
                    />
                  </Field>
                  <Field label="Type" helper="Controls auto-categorization">
                    <SelectInput
                      value={acct.type}
                      onChange={(e) =>
                        update(idx, {
                          type: e.target.value as AccountType,
                        })
                      }
                    >
                      {(Object.keys(TYPE_LABELS) as AccountType[]).map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                </div>
                <div className="mt-3 flex justify-end">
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
      {accounts.length > 0 ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-4"
          onClick={() => onChange([...accounts, newAccount()])}
        >
          Add account
        </Button>
      ) : null}
    </section>
  );
}