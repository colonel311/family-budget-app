import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  masterTransactions,
  transactionOverrides,
  transactionSplits,
  type TransactionKind,
  type SpendClass,
} from "@/db/schema";
import { createCategorizationRule } from "@/lib/categorization-rules";

export function getMasterById(id: string) {
  return getDb()
    .select()
    .from(masterTransactions)
    .where(eq(masterTransactions.id, id))
    .get();
}

export function upsertOverride(input: {
  masterTransactionId: string;
  bucket?: string | null;
  kind?: TransactionKind | null;
  merchantDisplay?: string | null;
  oneOff?: boolean;
  spendClass?: SpendClass | null;
  notes?: string | null;
  excluded?: boolean;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .select()
    .from(transactionOverrides)
    .where(
      eq(transactionOverrides.masterTransactionId, input.masterTransactionId)
    )
    .get();

  if (existing) {
    db.update(transactionOverrides)
      .set({
        bucket:
          input.bucket !== undefined ? input.bucket : existing.bucket,
        kind: input.kind !== undefined ? input.kind : existing.kind,
        merchantDisplay:
          input.merchantDisplay !== undefined
            ? input.merchantDisplay
            : existing.merchantDisplay,
        oneOff:
          input.oneOff !== undefined ? input.oneOff : existing.oneOff,
        spendClass:
          input.spendClass !== undefined
            ? input.spendClass
            : existing.spendClass,
        notes:
          input.notes !== undefined ? input.notes : existing.notes,
        excluded:
          input.excluded !== undefined
            ? input.excluded
            : existing.excluded,
        updatedAt: now,
      })
      .where(eq(transactionOverrides.id, existing.id))
      .run();
  } else {
    db.insert(transactionOverrides)
      .values({
        masterTransactionId: input.masterTransactionId,
        bucket: input.bucket ?? null,
        kind: input.kind ?? null,
        merchantDisplay: input.merchantDisplay ?? null,
        oneOff: input.oneOff ?? false,
        spendClass: input.spendClass ?? null,
        notes: input.notes ?? null,
        excluded: input.excluded ?? false,
        updatedAt: now,
      })
      .run();
  }
}

export function resetOverride(masterTransactionId: string) {
  const db = getDb();
  db.delete(transactionSplits)
    .where(eq(transactionSplits.masterTransactionId, masterTransactionId))
    .run();
  db.delete(transactionOverrides)
    .where(
      eq(transactionOverrides.masterTransactionId, masterTransactionId)
    )
    .run();
}

export function replaceSplits(
  masterTransactionId: string,
  splits: {
    bucket: string;
    kind: TransactionKind;
    amountUsdCents: number;
    notes?: string | null;
  }[]
) {
  const master = getMasterById(masterTransactionId);
  if (!master) throw new Error("Master transaction not found");

  const sum = splits.reduce((a, s) => a + s.amountUsdCents, 0);
  if (sum !== master.amountUsdCents) {
    throw new Error(
      `Split sum ${sum} must equal master amount ${master.amountUsdCents}`
    );
  }

  const db = getDb();
  db.delete(transactionSplits)
    .where(eq(transactionSplits.masterTransactionId, masterTransactionId))
    .run();

  for (const s of splits) {
    db.insert(transactionSplits)
      .values({
        masterTransactionId,
        bucket: s.bucket,
        kind: s.kind,
        amountUsdCents: s.amountUsdCents,
        notes: s.notes ?? null,
      })
      .run();
  }
}

export function createRuleFromMerchant(input: {
  pattern: string;
  bucket: string;
  kind: TransactionKind;
  matchField?: "merchant" | "description";
  priority?: number;
}) {
  return createCategorizationRule({
    pattern: input.pattern,
    matchField: input.matchField ?? "merchant",
    bucket: input.bucket,
    kind: input.kind,
    priority: input.priority ?? 50,
  });
}

export function assertMasterImmutable(
  masterId: string,
  before: ReturnType<typeof getMasterById>
) {
  const after = getMasterById(masterId);
  if (!after || !before) return;
  const keys = [
    "date",
    "account",
    "merchantRaw",
    "descriptionRaw",
    "amountUsdCents",
    "source",
    "sourceId",
    "importedAt",
  ] as const;
  for (const k of keys) {
    if (after[k] !== before[k]) {
      throw new Error(`Master transaction mutated field ${k}`);
    }
  }
}