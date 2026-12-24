import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  getBackupsDirectory,
  readLiveDatabaseSnapshot,
  sanitizeBackupBasename,
} from "@/lib/database-backup";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file") ?? "current";

  let filePath: string;
  let downloadName: string;

  if (file === "current") {
    downloadName = `budget-${new Date().toISOString().slice(0, 10)}.db`;
    try {
      const buffer = await readLiveDatabaseSnapshot();
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${downloadName}"`,
          "Content-Length": String(buffer.length),
        },
      });
    } catch (e) {
      if (e instanceof Error && e.message === "NO_DATABASE") {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
      throw e;
    }
  } else {
    const basename = sanitizeBackupBasename(file);
    if (!basename) {
      return NextResponse.json({ error: "Invalid backup name" }, { status: 400 });
    }
    filePath = path.join(getBackupsDirectory(), basename);
    downloadName = basename.replace(/^budget-/, "budget-backup-");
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