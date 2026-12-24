import type Database from "better-sqlite3";
import { LEGACY_DEFAULT_ACCOUNTS } from "./legacy-accounts";

function columnExists(
  sqlite: Database.Database,
  table: string,
  column: string
): boolean {
  const cols = sqlite
    .prepare(`PRAGMA table_info(${table})`)
    .all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function tableExists(sqlite: Database.Database, table: string): boolean {
  const row = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name=?`
    )
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

/** Idempotent upgrades for databases created before newer columns existed. */
export function ensureSchemaUpgrades(sqlite: Database.Database): void {
  if (!columnExists(sqlite, "category_limits", "spend_class")) {
    sqlite.exec(
      `ALTER TABLE category_limits ADD COLUMN spend_class TEXT NOT NULL DEFAULT 'variable'`
    );
  }
  if (!columnExists(sqlite, "transaction_overrides", "spend_class")) {
    sqlite.exec(`ALTER TABLE transaction_overrides ADD COLUMN spend_class TEXT`);
  }
  if (!tableExists(sqlite, "classification_dismissals")) {
    sqlite.exec(`
      CREATE TABLE classification_dismissals (
        proposal_key TEXT PRIMARY KEY NOT NULL,
        dismissed_at TEXT NOT NULL
      )
    `);
  }
  ensureAccountsTable(sqlite);
}

function ensureAccountsTable(sqlite: Database.Database): void {
  if (!tableExists(sqlite, "accounts")) {
    sqlite.exec(`
      CREATE TABLE accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL CHECK (type IN ('checking', 'card', 'savings'))
      )
    `);
  }
  backfillAccountsIfEmpty(sqlite);
}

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