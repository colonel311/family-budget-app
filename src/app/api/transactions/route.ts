import { NextResponse } from "next/server";
import { getEffectiveLedger, type LedgerFilters } from "@/lib/ledger";
import type { TransactionKind } from "@/db/schema";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const filters: LedgerFilters = {
    startDate: url.searchParams.get("startDate") ?? undefined,
    endDate: url.searchParams.get("endDate") ?? undefined,
    account: url.searchParams.get("account") ?? undefined,
    bucket: url.searchParams.get("bucket") ?? undefined,
    kind: (url.searchParams.get("kind") as TransactionKind) ?? undefined,
    uncategorizedOnly: url.searchParams.get("uncategorizedOnly") === "1",
    overriddenOnly: url.searchParams.get("overriddenOnly") === "1",
    oneOffOnly: url.searchParams.get("oneOffOnly") === "1",
    search: url.searchParams.get("search") ?? undefined,
  };
  const lines = getEffectiveLedger(filters);
  return NextResponse.json({ transactions: lines });
}