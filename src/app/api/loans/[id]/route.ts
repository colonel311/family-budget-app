import { NextResponse } from "next/server";
import {
  buildLoanSnapshot,
  deleteLoan,
  getLoan,
  updateLoan,
  type LoanInput,
} from "@/lib/loans";
import { referenceAsOfDate } from "@/lib/reference-date";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const loanId = Number(id);
  if (!getLoan(loanId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await req.json()) as Partial<LoanInput>;
  const loan = updateLoan(loanId, body);
  return NextResponse.json({
    loan: buildLoanSnapshot(loan, referenceAsOfDate()),
  });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const loanId = Number(id);
  if (!getLoan(loanId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  deleteLoan(loanId);
  return NextResponse.json({ ok: true });
}