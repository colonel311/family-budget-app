import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import {
  budgetSettings,
  categoryLimits,
  loans,
  recurringBills,
  sinkingFunds,
} from "@/db/schema";
import { getBudgetSettings, getCategoryLimits, getRecurringBills, getSinkingFunds } from "@/lib/ledger";
import { getDbPath } from "@/db/client";
import fs from "node:fs";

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
    dataInfo: {
      databasePath,
      databaseExists,
      databaseSizeBytes,
      backupsDirectory: `${databasePath.replace(/[/\\][^/\\]+$/, "")}/backups`,
    },
  });
}

export async function PUT(req: Request) {
  const body = await req.json();
  const db = getDb();

  if (body.monthlyNetCashTargetCents !== undefined) {
    db.insert(budgetSettings)
      .values({
        id: 1,
        monthlyNetCashTargetCents: body.monthlyNetCashTargetCents,
      })
      .onConflictDoUpdate({
        target: budgetSettings.id,
        set: {
          monthlyNetCashTargetCents: body.monthlyNetCashTargetCents,
        },
      })
      .run();
  }

  if (body.categoryLimits) {
    for (const row of body.categoryLimits as {
      bucket: string;
      monthlyLimitCents: number;
      spendClass?: "fixed" | "variable";
    }[]) {
      db.insert(categoryLimits)
        .values({
          bucket: row.bucket,
          monthlyLimitCents: row.monthlyLimitCents,
          spendClass: row.spendClass ?? "variable",
        })
        .onConflictDoUpdate({
          target: categoryLimits.bucket,
          set: {
            monthlyLimitCents: row.monthlyLimitCents,
            ...(row.spendClass !== undefined
              ? { spendClass: row.spendClass }
              : {}),
          },
        })
        .run();
    }
  }

  if (body.recurringBills) {
    db.update(loans).set({ recurringBillId: null }).run();
    db.delete(recurringBills).run();
    for (const bill of body.recurringBills) {
      db.insert(recurringBills).values(bill).run();
    }
  }

  if (body.sinkingFunds) {
    db.delete(sinkingFunds).run();
    for (const fund of body.sinkingFunds) {
      db.insert(sinkingFunds).values(fund).run();
    }
  }

  return NextResponse.json({ ok: true });
}