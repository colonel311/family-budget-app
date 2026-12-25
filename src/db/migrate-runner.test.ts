import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { runDatabaseMigrations } from "./migrate-runner";
import { tableExists } from "./legacy-schema-patches";

const testDb = path.join(process.cwd(), "data", "test-legacy-migrate.db");

function removeDbArtifacts(dbPath: string) {
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

afterEach(() => {
  removeDbArtifacts(testDb);
});

describe("runDatabaseMigrations", () => {
  it("baselines a pre-drizzle database and marks migrations applied", () => {
    removeDbArtifacts(testDb);
    const sqlite = new Database(testDb);
    sqlite.pragma("foreign_keys = ON");
    sqlite.exec(`
      CREATE TABLE master_transactions (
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
      CREATE TABLE category_limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        bucket TEXT NOT NULL UNIQUE,
        monthly_limit_cents INTEGER NOT NULL
      );
    `);
    sqlite.close();

    const conn = new Database(testDb);
    conn.pragma("foreign_keys = ON");
    runDatabaseMigrations(conn);

    expect(tableExists(conn, "__drizzle_migrations")).toBe(true);
    expect(tableExists(conn, "classification_dismissals")).toBe(true);
    const cols = conn
      .prepare(`PRAGMA table_info(category_limits)`)
      .all() as { name: string }[];
    expect(cols.some((c) => c.name === "spend_class")).toBe(true);

    const journalCount = conn
      .prepare(`SELECT COUNT(*) as c FROM __drizzle_migrations`)
      .get() as { c: number };
    expect(journalCount.c).toBeGreaterThan(0);

    conn.close();
  });
});