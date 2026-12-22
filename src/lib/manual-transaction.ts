import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import { deterministicId } from "@/lib/import-csv";
import { upsertOverride } from "@/lib/overrides";
import type { TransactionKind } from "@/db/schema";

const SOURCE = "manual";

export type ManualTransactionInput = {
  date: string;
  account: string;
  merchantRaw: string;
  descriptionRaw: string;
  amountUsdCents: number;
  bucket?: string | null;
  kind?: TransactionKind | null;
  merchantDisplay?: string | null;
  notes?: string | null;
};

export function insertManualTransaction(input: ManualTransactionInput) {
  const sourceId = randomUUID();
  const id = deterministicId(SOURCE, sourceId);
  const now = new Date().toISOString();

  const db = getDb();
  const result = db
    .insert(masterTransactions)
    .values({
      id,
      date: input.date,
      account: input.account,
      merchantRaw: input.merchantRaw,
      descriptionRaw: input.descriptionRaw,
      amountUsdCents: input.amountUsdCents,
      source: SOURCE,
      sourceId,
      importedAt: now,
    })
    .onConflictDoNothing()
    .run();

  if (
    input.bucket ||
    input.kind ||
    input.merchantDisplay ||
    input.notes
  ) {
    upsertOverride({
      masterTransactionId: id,
      bucket: input.bucket ?? null,
      kind: input.kind ?? null,
      merchantDisplay: input.merchantDisplay ?? null,
      notes: input.notes ?? null,
    });
  }

  return { id, inserted: Boolean(result.changes) };
}