import { createDatabaseBackup } from "@/lib/database-backup";
import { getDbPath } from "./client";
import fs from "node:fs";

async function main() {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error(
      `No database found at ${dbPath}. Run npm run db:migrate or npm run db:seed first.`
    );
    process.exit(1);
  }

  const record = await createDatabaseBackup();
  console.log(`Backed up to ${getDbPath().replace(/[/\\][^/\\]+$/, "")}/backups/${record.filename}`);
}

void main();