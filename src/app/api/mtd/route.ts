import { NextResponse } from "next/server";
import { buildMtdSnapshot } from "@/lib/ledger";
import { referenceAsOfDate, referenceYearMonth } from "@/lib/reference-date";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const refDefault = referenceYearMonth();
  const asOf = url.searchParams.get("asOf") ?? referenceAsOfDate();
  const year = Number(url.searchParams.get("year") ?? refDefault.year);
  const month = Number(url.searchParams.get("month") ?? refDefault.month);
  const snap = buildMtdSnapshot(year, month, asOf);
  return NextResponse.json(snap);
}