import { NextResponse } from "next/server";
import {
  createCategorizationRule,
  listCategorizationRules,
} from "@/lib/categorization-rules";
import { categorizationRuleInputSchema } from "@/lib/categorization-rules-schema";

export async function GET() {
  return NextResponse.json({ rules: listCategorizationRules() });
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = categorizationRuleInputSchema.safeParse(json);
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join("; ");
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const rule = createCategorizationRule(parsed.data);
  return NextResponse.json({ rule }, { status: 201 });
}