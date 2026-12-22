import { NextResponse } from "next/server";
import { createRuleFromMerchant, getMasterById } from "@/lib/overrides";
import type { TransactionKind } from "@/db/schema";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const master = getMasterById(id);
  if (!master) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = await req.json();
  const pattern = (body.pattern ?? master.merchantRaw).toLowerCase();
  createRuleFromMerchant({
    pattern,
    bucket: body.bucket,
    kind: body.kind as TransactionKind,
  });
  return NextResponse.json({ ok: true });
}