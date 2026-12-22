import { NextResponse } from "next/server";
import {
  assertMasterImmutable,
  getMasterById,
  replaceSplits,
  resetOverride,
  upsertOverride,
} from "@/lib/overrides";
import type { TransactionKind } from "@/db/schema";
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const master = getMasterById(id);
  if (!master) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ master });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const masterBefore = getMasterById(id);
  if (!masterBefore) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = await req.json();
  upsertOverride({
    masterTransactionId: id,
    bucket: body.bucket,
    kind: body.kind as TransactionKind,
    merchantDisplay: body.merchantDisplay,
    oneOff: body.oneOff,
    notes: body.notes,
    excluded: body.excluded,
  });
  if (body.splits) {
    replaceSplits(id, body.splits);
  }
  assertMasterImmutable(id, masterBefore);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const masterBefore = getMasterById(id);
  if (!masterBefore) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  resetOverride(id);
  assertMasterImmutable(id, masterBefore);
  return NextResponse.json({ ok: true });
}