import { NextResponse } from "next/server";
import { getEffectiveLedger } from "@/lib/ledger";
import { referenceYearMonth } from "@/lib/reference-date";
import {
  LEDGER_LINE_ORDER_DESC,
  paginateLedgerLines,
  parseTransactionsListQuery,
} from "@/lib/transactions-list";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = referenceYearMonth();
  const parsed = parseTransactionsListQuery(url.searchParams, ref);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { filters, offset, limit, scope } = parsed;
  const lines = getEffectiveLedger(filters);
  const page = paginateLedgerLines(lines, offset, limit);
  return NextResponse.json({
    ...page,
    scope,
    order: LEDGER_LINE_ORDER_DESC,
  });
}