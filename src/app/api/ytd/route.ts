import { NextResponse } from "next/server";
import { buildYtdSnapshot } from "@/lib/ledger";
import { referenceAsOfDate } from "@/lib/reference-date";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const asOf = url.searchParams.get("asOf") ?? referenceAsOfDate();
  const year = Number(url.searchParams.get("year") ?? asOf.slice(0, 4));
  const snap = buildYtdSnapshot(year, asOf);
  return NextResponse.json(snap);
}