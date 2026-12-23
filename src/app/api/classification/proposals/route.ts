import { NextResponse } from "next/server";
import {
  acceptFixedExpenseProposal,
  dismissFixedExpenseProposal,
  getFixedExpenseProposals,
} from "@/lib/classification-proposals";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const minConfidence = Number(url.searchParams.get("minConfidence") ?? "0");
  const proposals = getFixedExpenseProposals(
    Number.isFinite(minConfidence) ? minConfidence : 0
  );
  return NextResponse.json({ proposals });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    action: "accept" | "dismiss";
    proposalKey: string;
  };

  if (!body.proposalKey || !body.action) {
    return NextResponse.json(
      { error: "proposalKey and action are required" },
      { status: 400 }
    );
  }

  if (body.action === "dismiss") {
    dismissFixedExpenseProposal(body.proposalKey);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "accept") {
    const result = acceptFixedExpenseProposal(body.proposalKey);
    if (!result.ok) {
      return NextResponse.json(
        { error: "Proposal not found or no longer active" },
        { status: 404 }
      );
    }
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}