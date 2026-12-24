import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { restoreDatabaseFromFile } from "@/lib/database-backup";

export async function POST(req: Request) {
  const formData = await req.formData();
  const entry = formData.get("file");
  if (!entry || !(entry instanceof File)) {
    return NextResponse.json({ error: "Choose a .db file to restore" }, { status: 400 });
  }

  if (!entry.name.toLowerCase().endsWith(".db")) {
    return NextResponse.json(
      { error: "File must be a SQLite database (.db)" },
      { status: 400 }
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "leak-check-restore-"));
  const tmpPath = path.join(tmpDir, "upload.db");
  try {
    const bytes = Buffer.from(await entry.arrayBuffer());
    fs.writeFileSync(tmpPath, bytes);

    const result = await restoreDatabaseFromFile(tmpPath);
    return NextResponse.json({
      ok: true,
      message: "Database restored. Refresh the page to load your data.",
      previousBackupFilename: result.previousBackupFilename,
    });
  } catch (e) {
    if (
      e instanceof Error &&
      (e.message === "INVALID_SQLITE" || e.message === "INVALID_BUDGET_SCHEMA")
    ) {
      return NextResponse.json(
        {
          error:
            "That file does not look like a household budget SQLite database.",
        },
        { status: 400 }
      );
    }
    throw e;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}