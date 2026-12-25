import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, getSqlite } from "@/db/client";
import { backfillAccountsIfEmpty } from "@/db/accounts-backfill";
import { LEGACY_DEFAULT_ACCOUNTS } from "@/db/legacy-accounts";
import { getAccounts } from "@/lib/accounts";

const testDb = path.join(process.cwd(), "data", "test-accounts-backfill.db");

function removeDbArtifacts(dbPath: string) {
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
});

afterAll(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
});

beforeEach(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
});

describe("backfillAccountsIfEmpty", () => {
  it("seeds legacy defaults on first migrate", () => {
    const rows = getAccounts();
    expect(rows).toHaveLength(LEGACY_DEFAULT_ACCOUNTS.length);
    for (const legacy of LEGACY_DEFAULT_ACCOUNTS) {
      expect(rows.some((r) => r.name === legacy.name && r.type === legacy.type)).toBe(
        true
      );
    }
  });

  it("adds distinct transaction account names as checking when table was empty", () => {
    const sqlite = getSqlite();
    sqlite.exec(`DELETE FROM accounts`);
    sqlite
      .prepare(
        `INSERT INTO master_transactions
        (id, date, account, merchant_raw, description_raw, amount_usd_cents, source, source_id, imported_at)
        VALUES ('x1', '2025-01-01', 'Custom Bank', 'A', 'B', -100, 'test', 't1', '2025-01-01')`
      )
      .run();
    backfillAccountsIfEmpty(sqlite);
    const rows = getAccounts();
    expect(rows.some((r) => r.name === "Custom Bank" && r.type === "checking")).toBe(
      true
    );
  });

  it("does not re-run when accounts already exist", () => {
    const sqlite = getSqlite();
    sqlite.exec(`DELETE FROM accounts`);
    sqlite
      .prepare(`INSERT INTO accounts (name, type) VALUES ('Only One', 'card')`)
      .run();
    backfillAccountsIfEmpty(sqlite);
    expect(getAccounts()).toHaveLength(1);
  });
});