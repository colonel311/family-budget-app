import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { recurringBills } from "@/db/schema";
import {
  buildAllLoanSnapshots,
  buildLoanSnapshot,
  createLoan,
  type LoanInput,
} from "@/lib/loans";
import { referenceAsOfDate } from "@/lib/reference-date";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const asOf = url.searchParams.get("asOf") ?? referenceAsOfDate();
  const snapshots = buildAllLoanSnapshots(asOf);
  const bills = getDb().select().from(recurringBills).all();
  return NextResponse.json({ loans: snapshots, recurringBills: bills });
}

export async function POST(req: Request) {
  const body = (await req.json()) as LoanInput;
  if (
    !body.name ||
    body.originalPrincipalCents == null ||
    body.currentBalanceCents == null ||
    body.annualRateBps == null ||
    body.monthlyPaymentCents == null ||
    body.termMonths == null ||
    !body.originationDate ||
    !body.paymentBucket
  ) {
    return NextResponse.json(
      { error: "Missing required loan fields" },
      { status: 400 }
    );
  }
  const loan = createLoan({
    ...body,
    interestPaidPriorCents: body.interestPaidPriorCents ?? 0,
  });
  const asOf = referenceAsOfDate();
  return NextResponse.json({
    loan: buildLoanSnapshot(loan, asOf),
  });
}