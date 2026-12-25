import fs from "node:fs";
import { execSync } from "node:child_process";
import { closeDatabase } from "@/db/client";

export function removeDbArtifacts(dbPath: string) {
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

/** Point DATABASE_URL at dbPath, wipe files, and run migrations. */
export function migrateFreshDb(dbPath: string) {
  process.env.DATABASE_URL = dbPath;
  closeDatabase();
  removeDbArtifacts(dbPath);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
}

export function seedIsolatedDb() {
  execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });
}