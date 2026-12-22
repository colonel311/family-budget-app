import fs from "node:fs";
import path from "node:path";
import { getDbPath, getSqlite } from "./client";

function main() {
  getSqlite();
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error(`No database found at ${dbPath}. Run npm run db:migrate or npm run db:seed first.`);
    process.exit(1);
  }

  const backupDir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dest = path.join(backupDir, `budget-${stamp}.db`);
  fs.copyFileSync(dbPath, dest);

  const wal = `${dbPath}-wal`;
  const shm = `${dbPath}-shm`;
  if (fs.existsSync(wal)) fs.copyFileSync(wal, `${dest}-wal`);
  if (fs.existsSync(shm)) fs.copyFileSync(shm, `${dest}-shm`);

  console.log(`Backed up to ${dest}`);
}

main();