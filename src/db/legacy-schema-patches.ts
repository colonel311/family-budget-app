import type Database from "better-sqlite3";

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

export function tableExists(sqlite: Database.Database, table: string): boolean {
  const row = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name=?`
    )
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

/**
 * Idempotent patches for databases created before incremental DDL lived in
 * schema-upgrades.ts. Fresh installs get the same shape from drizzle/0000.
 */
export function applyLegacySchemaPatches(sqlite: Database.Database): void {
  if (
    tableExists(sqlite, "category_limits") &&
    !columnExists(sqlite, "category_limits", "spend_class")
  ) {
    sqlite.exec(
      `ALTER TABLE category_limits ADD COLUMN spend_class TEXT NOT NULL DEFAULT 'variable'`
    );
  }
  if (
    tableExists(sqlite, "transaction_overrides") &&
    !columnExists(sqlite, "transaction_overrides", "spend_class")
  ) {
    sqlite.exec(
      `ALTER TABLE transaction_overrides ADD COLUMN spend_class TEXT`
    );
  }
  if (!tableExists(sqlite, "classification_dismissals")) {
    sqlite.exec(`
      CREATE TABLE classification_dismissals (
        proposal_key TEXT PRIMARY KEY NOT NULL,
        dismissed_at TEXT NOT NULL
      )
    `);
  }
  if (!tableExists(sqlite, "accounts")) {
    sqlite.exec(`
      CREATE TABLE accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL CHECK (type IN ('checking', 'card', 'savings'))
      )
    `);
  }
  if (!tableExists(sqlite, "refund_net_links")) {
    sqlite.exec(`
      CREATE TABLE refund_net_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        refund_master_id TEXT NOT NULL REFERENCES master_transactions(id),
        purchase_master_id TEXT NOT NULL REFERENCES master_transactions(id),
        confirmed_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS refund_net_refund_uid ON refund_net_links (refund_master_id);
      CREATE UNIQUE INDEX IF NOT EXISTS refund_net_purchase_uid ON refund_net_links (purchase_master_id);
      CREATE INDEX IF NOT EXISTS refund_net_purchase_idx ON refund_net_links (purchase_master_id);
    `);
  }
}