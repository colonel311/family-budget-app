import { createHash } from "node:crypto";
import { getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";

export type CsvRow = Record<string, string>;

export type ColumnMapping = {
  date: string;
  account: string;
  merchant: string;
  description: string;
  amount: string;
  sourceId?: string;
};

export function deterministicId(
  source: string,
  sourceId: string
): string {
  return createHash("sha256")
    .update(`${source}:${sourceId}`)
    .digest("hex")
    .slice(0, 32);
}

export function parseAmountToCents(raw: string): number {
  const cleaned = raw.replace(/[$,\s]/g, "");
  const negative =
    cleaned.startsWith("-") ||
    (cleaned.startsWith("(") && cleaned.endsWith(")"));
  const numStr = cleaned.replace(/[()]/g, "");
  const num = Number(numStr);
  if (Number.isNaN(num)) throw new Error(`Invalid amount: ${raw}`);
  const cents = Math.round(num * 100);
  return negative ? -Math.abs(cents) : cents;
}

export type MappedTransaction = {
  id: string;
  date: string;
  account: string;
  merchantRaw: string;
  descriptionRaw: string;
  amountUsdCents: number;
  source: string;
  sourceId: string;
};

export function mapRows(
  rows: CsvRow[],
  mapping: ColumnMapping,
  source: string,
  accountingSigns = false
): MappedTransaction[] {
  const out: MappedTransaction[] = [];
  for (const row of rows) {
    const sourceId =
      (mapping.sourceId ? row[mapping.sourceId] : undefined) ??
      createHash("sha256")
        .update(
          [
            row[mapping.date],
            row[mapping.account],
            row[mapping.merchant],
            row[mapping.amount],
          ].join("|")
        )
        .digest("hex")
        .slice(0, 24);

    const id = deterministicId(source, sourceId);
    out.push({
      id,
      date: row[mapping.date].trim(),
      account: row[mapping.account].trim(),
      merchantRaw: row[mapping.merchant].trim(),
      descriptionRaw: (row[mapping.description] ?? "").trim(),
      amountUsdCents: accountingSigns
        ? -parseAmountToCents(row[mapping.amount])
        : parseAmountToCents(row[mapping.amount]),
      source,
      sourceId,
    });
  }
  return out;
}

export function previewImport(
  mapped: MappedTransaction[]
): {
  total: number;
  newCount: number;
  duplicateCount: number;
  duplicates: string[];
} {
  const db = getDb();
  const existing = db.select().from(masterTransactions).all();
  const existingIds = new Set(existing.map((e) => e.id));
  const duplicates: string[] = [];
  let newCount = 0;
  for (const m of mapped) {
    if (existingIds.has(m.id)) {
      duplicates.push(m.id);
    } else {
      newCount += 1;
    }
  }
  return {
    total: mapped.length,
    newCount,
    duplicateCount: duplicates.length,
    duplicates,
  };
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
  return { inserted, skipped };
}

export function parseCsv(text: string): CsvRow[] {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const row: CsvRow = {};
    headers.forEach((h, i) => {
      row[h.trim()] = (cols[i] ?? "").trim();
    });
    return row;
  });
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}