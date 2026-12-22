import { NextResponse } from "next/server";
import {
  createDatabaseBackup,
  listLocalBackups,
} from "@/lib/database-backup";

export async function POST() {
  try {
    const backup = await createDatabaseBackup();
    return NextResponse.json({
      ok: true,
      backup,
      backups: listLocalBackups(),
    });
  } catch (e) {
    if (e instanceof Error && e.message === "NO_DATABASE") {
      return NextResponse.json(
        { error: "No database file yet. Import data or run migrations first." },
        { status: 400 }
      );
    }
    throw e;
  }
}