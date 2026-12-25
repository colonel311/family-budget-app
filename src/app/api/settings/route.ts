import { NextResponse } from "next/server";
import { getDbPath } from "@/db/client";
import fs from "node:fs";
import { getAccounts } from "@/lib/accounts";
import { getBudgetSettings, getCategoryLimits, getRecurringBills, getSinkingFunds } from "@/lib/ledger";
import { settingsPutSchema } from "@/lib/settings-put-schema";
import {
  SettingsSyncError,
  applySettingsPut,
} from "@/lib/settings-sync";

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
    settings: getBudgetSettings(),
    categoryLimits: getCategoryLimits(),
    recurringBills: getRecurringBills(),
    sinkingFunds: getSinkingFunds(),
    accounts: getAccounts(),
    dataInfo: {
      databasePath,
      databaseExists,
      databaseSizeBytes,
      backupsDirectory: `${databasePath.replace(/[/\\][^/\\]+$/, "")}/backups`,
    },
  });
}

export async function PUT(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = settingsPutSchema.safeParse(json);
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    applySettingsPut(parsed.data);
  } catch (err) {
    if (err instanceof SettingsSyncError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  return NextResponse.json({ ok: true });
}