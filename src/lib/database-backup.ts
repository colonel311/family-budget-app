import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDatabase, getDbPath, getSqlite } from "@/db/client";
import { clearReferenceDateCache } from "@/lib/reference-date";

const SQLITE_HEADER = Buffer.from("SQLite format 3\u0000");

/** Core tables that identify a household budget SQLite export. */
export const REQUIRED_BUDGET_TABLES = [
  "master_transactions",
  "transaction_overrides",
  "transaction_splits",
  "categorization_rules",
  "budget_settings",
  "category_limits",
  "recurring_bills",
  "sinking_funds",
  "loans",
  "classification_dismissals",
] as const;

function budgetTableExists(sqlite: Database.Database, table: string): boolean {
  const row = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name=?`
    )
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

export function assertBudgetDatabaseSchema(filePath: string): void {
  const sqlite = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    for (const table of REQUIRED_BUDGET_TABLES) {
      if (!budgetTableExists(sqlite, table)) {
        throw new Error("INVALID_BUDGET_SCHEMA");
      }
    }
  } finally {
    sqlite.close();
  }
}

export function getBackupsDirectory(): string {
  return path.join(path.dirname(getDbPath()), "backups");
}

function backupTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

export function sanitizeBackupBasename(name: string): string | null {
  const base = path.basename(name);
  if (!/^budget-[0-9T-]+\.db$/.test(base)) return null;
  return base;
}

export function isSqliteDatabaseFile(filePath: string): boolean {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(16);
    const read = fs.readSync(fd, buf, 0, 16, 0);
    return read === 16 && buf.equals(SQLITE_HEADER);
  } finally {
    fs.closeSync(fd);
  }
}

export type BackupRecord = {
  filename: string;
  sizeBytes: number;
  createdAt: string;
};

export function listLocalBackups(): BackupRecord[] {
  const dir = getBackupsDirectory();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".db") && !f.includes("-wal") && !f.includes("-shm"))
    .map((filename) => {
      const full = path.join(dir, filename);
      const stat = fs.statSync(full);
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createDatabaseBackup(): Promise<BackupRecord> {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error("NO_DATABASE");
  }

  const backupDir = getBackupsDirectory();
  fs.mkdirSync(backupDir, { recursive: true });

  const filename = `budget-${backupTimestamp()}.db`;
  const dest = path.join(backupDir, filename);

  const sqlite = getSqlite();
  await sqlite.backup(dest);

  const stat = fs.statSync(dest);
  return {
    filename,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

/** Consistent snapshot of the live DB (WAL-safe) for download. */
export async function readLiveDatabaseSnapshot(): Promise<Buffer> {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error("NO_DATABASE");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "leak-check-download-"));
  const dest = path.join(tmpDir, "snapshot.db");
  try {
    const sqlite = getSqlite();
    await sqlite.backup(dest);
    return fs.readFileSync(dest);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

/** Replace live DB with uploaded file; backs up current DB first when it exists. */
export async function restoreDatabaseFromFile(
  uploadedPath: string
): Promise<{ previousBackupFilename: string | null }> {
  if (!isSqliteDatabaseFile(uploadedPath)) {
    throw new Error("INVALID_SQLITE");
  }
  assertBudgetDatabaseSchema(uploadedPath);

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  let previousBackupFilename: string | null = null;
  if (fs.existsSync(dbPath)) {
    const prior = await createDatabaseBackup();
    previousBackupFilename = prior.filename;
  }

  closeDatabase();

  const wal = `${dbPath}-wal`;
  const shm = `${dbPath}-shm`;
  if (fs.existsSync(wal)) fs.unlinkSync(wal);
  if (fs.existsSync(shm)) fs.unlinkSync(shm);

  fs.copyFileSync(uploadedPath, dbPath);
  clearReferenceDateCache();
  return { previousBackupFilename };
}