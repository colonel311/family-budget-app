import { NextResponse } from "next/server";
import { createRuleFromMerchant, getMasterById } from "@/lib/overrides";
import { categorizationRuleInputSchema } from "@/lib/categorization-rules-schema";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const master = getMasterById(id);
  if (!master) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = (json ?? {}) as Record<string, unknown>;
  const parsed = categorizationRuleInputSchema.safeParse({
    pattern: body.pattern ?? master.merchantRaw,
    matchField: body.matchField ?? "merchant",
    bucket: body.bucket,
    kind: body.kind,
    priority: body.priority ?? 50,
  });
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const rule = createRuleFromMerchant({
    pattern: parsed.data.pattern,
    matchField: parsed.data.matchField,
    bucket: parsed.data.bucket,
    kind: parsed.data.kind,
    priority: parsed.data.priority,
  });
  return NextResponse.json({ ok: true, rule });
}