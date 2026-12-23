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
}