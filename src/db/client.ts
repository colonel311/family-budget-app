import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { ensureSchemaUpgrades } from "./schema-upgrades";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_PATH = path.join(process.cwd(), "data", "budget.db");

let sqlite: Database.Database | null = null;
let db: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDbPath(): string {
  return process.env.DATABASE_URL ?? DEFAULT_PATH;
}

const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS master_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  account TEXT NOT NULL,
  merchant_raw TEXT NOT NULL,
  description_raw TEXT NOT NULL,
  amount_usd_cents INTEGER NOT NULL,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  imported_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS master_source_uid ON master_transactions (source, source_id);
CREATE INDEX IF NOT EXISTS master_date_idx ON master_transactions (date);
CREATE INDEX IF NOT EXISTS master_account_idx ON master_transactions (account);
CREATE TABLE IF NOT EXISTS transaction_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  master_transaction_id TEXT NOT NULL REFERENCES master_transactions(id),
  bucket TEXT,
  kind TEXT,
  merchant_display TEXT,
  one_off INTEGER NOT NULL DEFAULT 0,
  spend_class TEXT,
  notes TEXT,
  excluded INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS override_master_uid ON transaction_overrides (master_transaction_id);
CREATE TABLE IF NOT EXISTS transaction_splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  master_transaction_id TEXT NOT NULL REFERENCES master_transactions(id),
  bucket TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount_usd_cents INTEGER NOT NULL,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS split_master_idx ON transaction_splits (master_transaction_id);
CREATE TABLE IF NOT EXISTS categorization_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  pattern TEXT NOT NULL,
  match_field TEXT NOT NULL DEFAULT 'merchant',
  bucket TEXT NOT NULL,
  kind TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100
);
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('checking', 'card', 'savings'))
);
CREATE TABLE IF NOT EXISTS budget_settings (
  id INTEGER PRIMARY KEY NOT NULL,
  monthly_net_cash_target_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS category_limits (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  bucket TEXT NOT NULL UNIQUE,
  monthly_limit_cents INTEGER NOT NULL,
  spend_class TEXT NOT NULL DEFAULT 'variable'
);
CREATE TABLE IF NOT EXISTS recurring_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  name TEXT NOT NULL,
  bucket TEXT NOT NULL,
  expected_amount_cents INTEGER NOT NULL,
  expected_day_of_month INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sinking_funds (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  name TEXT NOT NULL,
  bucket TEXT NOT NULL,
  monthly_reserve_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  name TEXT NOT NULL,
  lender TEXT,
  original_principal_cents INTEGER NOT NULL,
  current_balance_cents INTEGER NOT NULL,
  annual_rate_bps INTEGER NOT NULL,
  monthly_payment_cents INTEGER NOT NULL,
  term_months INTEGER NOT NULL,
  origination_date TEXT NOT NULL,
  interest_paid_prior_cents INTEGER NOT NULL DEFAULT 0,
  payment_bucket TEXT NOT NULL,
  recurring_bill_id INTEGER REFERENCES recurring_bills(id),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS classification_dismissals (
  proposal_key TEXT PRIMARY KEY NOT NULL,
  dismissed_at TEXT NOT NULL
);
`;

export function getSqlite(): Database.Database {
  if (!sqlite) {
    const dbPath = getDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    sqlite = new Database(dbPath);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.exec(MIGRATION_SQL);
    ensureSchemaUpgrades(sqlite);
  }
  return sqlite;
}

export function getDb() {
  if (!db) {
    db = drizzle(getSqlite(), { schema });
  }
  return db;
}

/** Close pooled connection (e.g. before replacing the database file on disk). */
export function closeDatabase(): void {
  if (sqlite) {
    sqlite.close();
    sqlite = null;
    db = null;
  }
}