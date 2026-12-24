import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import Database from "better-sqlite3";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import {
  assertBudgetDatabaseSchema,
  readLiveDatabaseSnapshot,
  restoreDatabaseFromFile,
  sanitizeBackupBasename,
} from "./database-backup";
import {
  clearReferenceDateCache,
  getMaxTransactionDate,
} from "./reference-date";

const testDb = path.join(process.cwd(), "data", "test-database-backup.db");

function removeDbArtifacts(dbPath: string) {
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

function emptySqliteFile(dest: string) {
  const db = new Database(dest);
  db.close();
}

function insertSampleTransaction(date: string) {
  getDb()
    .insert(masterTransactions)
    .values({
      id: `tx-${date}`,
      date,
      account: "Checking",
      merchantRaw: "Test Merchant",
      descriptionRaw: "Test",
      amountUsdCents: -1000,
      source: "test",
      sourceId: `sid-${date}`,
      importedAt: new Date().toISOString(),
    })
    .run();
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
  clearReferenceDateCache();
  removeDbArtifacts(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
});

describe("sanitizeBackupBasename", () => {
  it("accepts valid backup filenames", () => {
    expect(sanitizeBackupBasename("budget-2025-12-22T12-00-00.db")).toBe(
      "budget-2025-12-22T12-00-00.db"
    );
  });

  it("strips directory traversal", () => {
    expect(sanitizeBackupBasename("../../../etc/passwd")).toBeNull();
    expect(sanitizeBackupBasename("../../budget-2025-12-22T12-00-00.db")).toBe(
      "budget-2025-12-22T12-00-00.db"
    );
  });

  it("rejects unexpected names", () => {
    expect(sanitizeBackupBasename("budget.db")).toBeNull();
    expect(sanitizeBackupBasename("evil.db")).toBeNull();
  });
});

describe("assertBudgetDatabaseSchema", () => {
  it("accepts a migrated budget database", () => {
    expect(() => assertBudgetDatabaseSchema(testDb)).not.toThrow();
  });

  it("rejects an empty SQLite file", () => {
    const empty = path.join(os.tmpdir(), `budget-empty-${Date.now()}.db`);
    emptySqliteFile(empty);
    try {
      expect(() => assertBudgetDatabaseSchema(empty)).toThrow(
        "INVALID_BUDGET_SCHEMA"
      );
    } finally {
      fs.unlinkSync(empty);
    }
  });
});

describe("readLiveDatabaseSnapshot", () => {
  it("includes recent writes via sqlite backup (WAL-safe)", async () => {
    insertSampleTransaction("2025-03-15");
    const buffer = await readLiveDatabaseSnapshot();
    closeDatabase();

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "leak-check-snap-"));
    const snapPath = path.join(tmpDir, "snap.db");
    fs.writeFileSync(snapPath, buffer);
    try {
      assertBudgetDatabaseSchema(snapPath);
      const ro = new Database(snapPath, { readonly: true });
      const row = ro
        .prepare("SELECT count(*) as c FROM master_transactions")
        .get() as { c: number };
      ro.close();
      expect(row.c).toBe(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("restoreDatabaseFromFile", () => {
  it("does not replace the live database when schema validation fails", async () => {
    insertSampleTransaction("2024-01-01");
    const wrongSchema = path.join(os.tmpdir(), `budget-wrong-${Date.now()}.db`);
    const foreign = new Database(wrongSchema);
    foreign.exec("CREATE TABLE unrelated (id INTEGER PRIMARY KEY)");
    foreign.close();
    try {
      await expect(restoreDatabaseFromFile(wrongSchema)).rejects.toThrow(
        "INVALID_BUDGET_SCHEMA"
      );
      expect(
        getDb().select().from(masterTransactions).all()
      ).toHaveLength(1);
    } finally {
      fs.unlinkSync(wrongSchema);
    }
  });

  it("clears the reference-date cache after a successful restore", async () => {
    insertSampleTransaction("2020-01-01");
    expect(getMaxTransactionDate()).toBe("2020-01-01");

    const donor = path.join(os.tmpdir(), `budget-donor-${Date.now()}.db`);
    const donorBytes = await readLiveDatabaseSnapshot();
    fs.writeFileSync(donor, donorBytes);
    closeDatabase();

    const donorSqlite = new Database(donor);
    donorSqlite.exec("DELETE FROM master_transactions");
    donorSqlite
      .prepare(
        `INSERT INTO master_transactions (
          id, date, account, merchant_raw, description_raw,
          amount_usd_cents, source, source_id, imported_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        "tx-donor",
        "2025-08-20",
        "Checking",
        "Donor",
        "Donor",
        -500,
        "test",
        "donor-1",
        new Date().toISOString()
      );
    donorSqlite.close();

    getDb();
    expect(getMaxTransactionDate()).toBe("2020-01-01");

    await restoreDatabaseFromFile(donor);
    expect(getMaxTransactionDate()).toBe("2025-08-20");

    fs.unlinkSync(donor);
  });
});