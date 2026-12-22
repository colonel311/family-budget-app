import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getDbPath } from "@/db/client";
import {
  getBackupsDirectory,
  sanitizeBackupBasename,
} from "@/lib/database-backup";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file") ?? "current";

  let filePath: string;
  let downloadName: string;

  if (file === "current") {
    filePath = getDbPath();
    downloadName = `leak-check-budget-${new Date().toISOString().slice(0, 10)}.db`;
  } else {
    const basename = sanitizeBackupBasename(file);
    if (!basename) {
      return NextResponse.json({ error: "Invalid backup name" }, { status: 400 });
    }
    filePath = path.join(getBackupsDirectory(), basename);
    downloadName = basename.replace(/^budget-/, "leak-check-backup-");
  }

  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(filePath);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${downloadName}"`,
      "Content-Length": String(buffer.length),
    },
  });
}