import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { LEGACY_DEFAULT_ACCOUNTS } from "@/db/legacy-accounts";
import { accounts, type AccountType } from "@/db/schema";
import {
  buildAccountTypeIndex,
  type AccountTypeIndex,
  isCashAccount,
} from "@/lib/accounts-index";

export { LEGACY_DEFAULT_ACCOUNTS };
export type { AccountTypeIndex } from "@/lib/accounts-index";
export { buildAccountTypeIndex, isCashAccount };

export type AccountRow = {
  id: number;
  name: string;
  type: AccountType;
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

export function loadAccountTypeIndex(): AccountTypeIndex {
  return buildAccountTypeIndex(getAccounts());
}