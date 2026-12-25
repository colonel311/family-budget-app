import fs from "node:fs";
import path from "node:path";
import { closeDatabase, getDbPath, getSqlite } from "./client";

function main() {
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  closeDatabase();
  getSqlite();
  console.log(`Migrated database at ${dbPath}`);
}

main();