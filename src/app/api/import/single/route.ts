import { NextResponse } from "next/server";
import {
  parseAccountingInputToLedgerCents,
  validateAccountingInput,
} from "@/lib/accounting-amount";
import { insertManualTransaction } from "@/lib/manual-transaction";
import { parseUsdToCents } from "@/lib/money";
import type { TransactionKind } from "@/db/schema";

export async function POST(req: Request) {
  const body = await req.json();
  if (
    !body.date ||
    !body.account ||
    !body.merchantRaw ||
    body.amount == null
  ) {
    return NextResponse.json(
      { error: "date, account, merchant, and amount are required" },
      { status: 400 }
    );
  }

  const kind = (body.kind as TransactionKind) ?? "expense";

  let amountUsdCents: number;
  try {
    if (typeof body.amountUsdCents === "number") {
      amountUsdCents = body.amountUsdCents;
    } else {
      const accountingCents = parseUsdToCents(String(body.amount));
      const validation = validateAccountingInput(kind, accountingCents);
      if (validation) {
        return NextResponse.json({ error: validation }, { status: 400 });
      }
      amountUsdCents = parseAccountingInputToLedgerCents(String(body.amount));
    }
  } catch {
    return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
  }

  const result = insertManualTransaction({
    date: body.date,
    account: body.account,
    merchantRaw: body.merchantRaw,
    descriptionRaw: body.descriptionRaw ?? "",
    amountUsdCents,
    bucket: body.bucket ?? null,
    kind: kind ?? null,
    merchantDisplay: body.merchantDisplay ?? null,
    notes: body.notes ?? null,
  });

  return NextResponse.json(result);
}