import type { AccountType } from "@/db/schema";

/** Row shape shared by DB accounts and in-memory budget tables. */
export type AccountNameTypeRow = {
  name: string;
  type: AccountType;
};

export type AccountTypeIndex = {
  checking: ReadonlySet<string>;
  card: ReadonlySet<string>;
  savings: ReadonlySet<string>;
};

export function buildAccountTypeIndex(
  rows: readonly AccountNameTypeRow[]
): AccountTypeIndex {
  const checking = new Set<string>();
  const card = new Set<string>();
  const savings = new Set<string>();
  for (const row of rows) {
    if (row.type === "checking") checking.add(row.name);
    else if (row.type === "card") card.add(row.name);
    else savings.add(row.name);
  }
  return { checking, card, savings };
}

export function isCashAccount(
  account: string,
  index: AccountTypeIndex
): boolean {
  return index.checking.has(account);
}