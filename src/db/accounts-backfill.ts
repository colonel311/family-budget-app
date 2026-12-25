import type Database from "better-sqlite3";
import { LEGACY_DEFAULT_ACCOUNTS } from "./legacy-accounts";

/** Seed legacy defaults and any transaction account names not yet configured. */
export function backfillAccountsIfEmpty(sqlite: Database.Database): void {
  const { c: count } = sqlite
    .prepare(`SELECT COUNT(*) as c FROM accounts`)
    .get() as { c: number };

  if (count > 0) return;

  const insert = sqlite.prepare(
    `INSERT OR IGNORE INTO accounts (name, type) VALUES (?, ?)`
  );
  for (const row of LEGACY_DEFAULT_ACCOUNTS) {
    insert.run(row.name, row.type);
  }
  const distinct = sqlite
    .prepare(`SELECT DISTINCT account FROM master_transactions`)
    .all() as { account: string }[];
  for (const { account } of distinct) {
    insert.run(account.trim(), "checking");
  }
}