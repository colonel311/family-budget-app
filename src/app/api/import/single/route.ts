import { NextResponse } from "next/server";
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

  let amountUsdCents: number;
  try {
    amountUsdCents =
      typeof body.amountUsdCents === "number"
        ? body.amountUsdCents
        : parseUsdToCents(String(body.amount));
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
    kind: (body.kind as TransactionKind) ?? null,
    merchantDisplay: body.merchantDisplay ?? null,
    notes: body.notes ?? null,
  });

  return NextResponse.json(result);
}