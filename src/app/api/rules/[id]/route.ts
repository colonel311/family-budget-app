import { NextResponse } from "next/server";
import {
  deleteCategorizationRule,
  getCategorizationRuleById,
  updateCategorizationRule,
} from "@/lib/categorization-rules";
import { categorizationRulePatchSchema } from "@/lib/categorization-rules-schema";

function parseRuleId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) return null;
  return id;
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id: idRaw } = await ctx.params;
  const id = parseRuleId(idRaw);
  if (id === null) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 });
  }
  const rule = getCategorizationRuleById(id);
  if (!rule) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ rule });
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id: idRaw } = await ctx.params;
  const id = parseRuleId(idRaw);
  if (id === null) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 });
  }
  if (!getCategorizationRuleById(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = categorizationRulePatchSchema.safeParse(json);
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json(
      { error: "No fields to update." },
      { status: 400 }
    );
  }

  const rule = updateCategorizationRule(id, parsed.data);
  return NextResponse.json({ rule });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id: idRaw } = await ctx.params;
  const id = parseRuleId(idRaw);
  if (id === null) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 });
  }
  const deleted = deleteCategorizationRule(id);
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}