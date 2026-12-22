import fs from "node:fs";
import path from "node:path";
import { closeDatabase, getDbPath, getSqlite } from "@/db/client";

const SQLITE_HEADER = Buffer.from("SQLite format 3\u0000");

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

/** Replace live DB with uploaded file; backs up current DB first when it exists. */
export async function restoreDatabaseFromFile(
  uploadedPath: string
): Promise<{ previousBackupFilename: string | null }> {
  if (!isSqliteDatabaseFile(uploadedPath)) {
    throw new Error("INVALID_SQLITE");
  }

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
  return { previousBackupFilename };
}