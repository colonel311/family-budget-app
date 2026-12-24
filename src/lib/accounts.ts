import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { LEGACY_DEFAULT_ACCOUNTS } from "@/db/legacy-accounts";
import { accounts, type AccountType } from "@/db/schema";

export { LEGACY_DEFAULT_ACCOUNTS };

export type AccountRow = {
  id: number;
  name: string;
  type: AccountType;
};

export type AccountTypeIndex = {
  checking: ReadonlySet<string>;
  card: ReadonlySet<string>;
  savings: ReadonlySet<string>;
};

export function getAccounts(): AccountRow[] {
  return getDb()
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
    })
    .from(accounts)
    .orderBy(asc(accounts.name))
    .all();
}

export function buildAccountTypeIndex(rows: AccountRow[]): AccountTypeIndex {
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

export function loadAccountTypeIndex(): AccountTypeIndex {
  return buildAccountTypeIndex(getAccounts());
}

export function isCashAccount(
  account: string,
  index: AccountTypeIndex = loadAccountTypeIndex()
): boolean {
  return index.checking.has(account);
}