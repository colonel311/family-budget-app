import { NextResponse } from "next/server";
import { getDbPath } from "@/db/client";
import fs from "node:fs";
import { getBackupsDirectory, listLocalBackups } from "@/lib/database-backup";

export async function GET() {
  const databasePath = getDbPath();
  let databaseExists = false;
  let databaseSizeBytes = 0;
  try {
    const stat = fs.statSync(databasePath);
    databaseExists = true;
    databaseSizeBytes = stat.size;
  } catch {
    databaseExists = false;
  }

  return NextResponse.json({
    dataInfo: {
      databasePath,
      databaseExists,
      databaseSizeBytes,
      backupsDirectory: getBackupsDirectory(),
    },
    backups: listLocalBackups(),
  });
}