import path from "node:path";
import type Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { backfillAccountsIfEmpty } from "./accounts-backfill";
import {
  applyLegacySchemaPatches,
  tableExists,
} from "./legacy-schema-patches";

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

function baselineLegacyDrizzleJournal(sqlite: Database.Database): void {
  if (tableExists(sqlite, "__drizzle_migrations")) return;

  const migrations = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
  });

  sqlite.exec(`CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
    id SERIAL PRIMARY KEY,
    hash text NOT NULL,
    created_at numeric
  );`);

  const insert = sqlite.prepare(
    `INSERT INTO "__drizzle_migrations" (hash, created_at) VALUES (?, ?)`
  );
  for (const entry of migrations) {
    insert.run(entry.hash, entry.folderMillis);
  }
}

/** Apply drizzle migrations plus account backfill (fresh and legacy databases). */
export function runDatabaseMigrations(sqlite: Database.Database): void {
  const legacyWithData =
    tableExists(sqlite, "master_transactions") &&
    !tableExists(sqlite, "__drizzle_migrations");

  if (legacyWithData) {
    applyLegacySchemaPatches(sqlite);
    baselineLegacyDrizzleJournal(sqlite);
  }

  const db = drizzle(sqlite);
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  backfillAccountsIfEmpty(sqlite);
}