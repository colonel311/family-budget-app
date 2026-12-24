import { getDb } from "@/db/client";
import { clearReferenceDateCache } from "@/lib/reference-date";
import { masterTransactions } from "@/db/schema";
import {
  previewImportAgainstIds,
  type MappedTransaction,
} from "@/lib/import-csv-parse";

export {
  deterministicId,
  mapRows,
  normalizeBankDate,
  parseAmountToCents,
  parseCsv,
  rowTransactionFingerprint,
  transactionFingerprint,
  validateColumnMapping,
  type ColumnMapping,
  type CsvRow,
  type MappedTransaction,
  type SameFileDuplicateGroup,
} from "@/lib/import-csv-parse";

export function previewImport(
  mapped: MappedTransaction[]
): ReturnType<typeof previewImportAgainstIds> {
  const db = getDb();
  const existing = db.select().from(masterTransactions).all();
  const existingIds = new Set(existing.map((e) => e.id));
  return previewImportAgainstIds(mapped, existingIds);
}

export function commitImport(mapped: MappedTransaction[]): {
  inserted: number;
  skipped: number;
} {
  const db = getDb();
  const now = new Date().toISOString();
  let inserted = 0;
  let skipped = 0;
  for (const m of mapped) {
    const result = db
      .insert(masterTransactions)
      .values({
        id: m.id,
        date: m.date,
        account: m.account,
        merchantRaw: m.merchantRaw,
        descriptionRaw: m.descriptionRaw,
        amountUsdCents: m.amountUsdCents,
        source: m.source,
        sourceId: m.sourceId,
        importedAt: now,
      })
      .onConflictDoNothing()
      .run();
    if (result.changes) inserted += 1;
    else skipped += 1;
  }
  clearReferenceDateCache();
  return { inserted, skipped };
}
