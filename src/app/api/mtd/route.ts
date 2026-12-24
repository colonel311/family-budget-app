import { NextResponse } from "next/server";
import { buildMtdSnapshot } from "@/lib/ledger";
import {
  parseMtdMonthFromSearch,
  type YearMonth,
} from "@/lib/mtd-navigation";
import { referenceAsOfDate, referenceYearMonth } from "@/lib/reference-date";

import type { MtdApiResponse } from "@/lib/mtd-api";

function parseYearMonthParams(
  url: URL,
  fallback: YearMonth
): YearMonth | { error: string } {
  const hasYear = url.searchParams.has("year");
  const hasMonth = url.searchParams.has("month");
  if (!hasYear && !hasMonth) return fallback;
  const parsed = parseMtdMonthFromSearch(
    url.searchParams.get("year"),
    url.searchParams.get("month")
  );
  if (!parsed) {
    return { error: "Invalid year or month query parameter." };
  }
  return parsed;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const refDefault = referenceYearMonth();
  const navAnchor: YearMonth = {
    year: refDefault.year,
    month: refDefault.month,
  };
  const selected = parseYearMonthParams(url, navAnchor);
  if ("error" in selected) {
    return NextResponse.json({ error: selected.error }, { status: 400 });
  }
  const asOf = url.searchParams.get("asOf") ?? referenceAsOfDate();
  const snap = buildMtdSnapshot(selected.year, selected.month, asOf);
  const body: MtdApiResponse = { ...snap, navAnchor };
  return NextResponse.json(body);
}