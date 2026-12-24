import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  categorizationRules,
  type TransactionKind,
} from "@/db/schema";
import type { RuleRow } from "@/lib/categorize";

export type CategorizationRuleRow = {
  id: number;
  pattern: string;
  matchField: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority: number;
};

export function listCategorizationRules(): CategorizationRuleRow[] {
  return getDb()
    .select()
    .from(categorizationRules)
    .orderBy(asc(categorizationRules.priority), asc(categorizationRules.id))
    .all();
}

export function getCategorizationRuleById(
  id: number
): CategorizationRuleRow | undefined {
  const row = getDb()
    .select()
    .from(categorizationRules)
    .where(eq(categorizationRules.id, id))
    .get();
  return row ?? undefined;
}

function normalizePattern(pattern: string): string {
  return pattern.trim().toLowerCase();
}

export function createCategorizationRule(input: {
  pattern: string;
  matchField: "merchant" | "description";
  bucket: string;
  kind: TransactionKind;
  priority: number;
}): CategorizationRuleRow {
  const db = getDb();
  const result = db
    .insert(categorizationRules)
    .values({
      pattern: normalizePattern(input.pattern),
      matchField: input.matchField,
      bucket: input.bucket,
      kind: input.kind,
      priority: input.priority,
    })
    .run();
  const created = getCategorizationRuleById(Number(result.lastInsertRowid));
  if (!created) {
    throw new Error("Failed to create categorization rule");
  }
  return created;
}

export function updateCategorizationRule(
  id: number,
  patch: Partial<{
    pattern: string;
    matchField: "merchant" | "description";
    bucket: string;
    kind: TransactionKind;
    priority: number;
  }>
): CategorizationRuleRow | undefined {
  const existing = getCategorizationRuleById(id);
  if (!existing) return undefined;

  const db = getDb();
  db.update(categorizationRules)
    .set({
      pattern:
        patch.pattern !== undefined
          ? normalizePattern(patch.pattern)
          : existing.pattern,
      matchField: patch.matchField ?? existing.matchField,
      bucket: patch.bucket ?? existing.bucket,
      kind: patch.kind ?? existing.kind,
      priority: patch.priority ?? existing.priority,
    })
    .where(eq(categorizationRules.id, id))
    .run();

  return getCategorizationRuleById(id);
}

export function deleteCategorizationRule(id: number): boolean {
  const result = getDb()
    .delete(categorizationRules)
    .where(eq(categorizationRules.id, id))
    .run();
  return result.changes > 0;
}

/** Rule rows without ids — used by ledger classification at read time. */
export function loadRuleRows(): RuleRow[] {
  return listCategorizationRules().map((r) => ({
    pattern: r.pattern,
    matchField: r.matchField,
    bucket: r.bucket,
    kind: r.kind,
    priority: r.priority,
  }));
}