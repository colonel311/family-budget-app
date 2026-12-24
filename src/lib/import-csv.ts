import { createHash } from "node:crypto";
import { getDb } from "@/db/client";
import { clearReferenceDateCache } from "@/lib/reference-date";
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

/** Normalize common US bank CSV date strings to ISO `YYYY-MM-DD`. */
export function normalizeBankDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slash) {
    const mm = slash[1].padStart(2, "0");
    const dd = slash[2].padStart(2, "0");
    return `${slash[3]}-${mm}-${dd}`;
  }
  const dash = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(trimmed);
  if (dash) {
    const mm = dash[1].padStart(2, "0");
    const dd = dash[2].padStart(2, "0");
    return `${dash[3]}-${mm}-${dd}`;
  }
  throw new Error(`Invalid date: ${raw}`);
}

const REQUIRED_MAPPING_KEYS = [
  "date",
  "account",
  "merchant",
  "amount",
] as const satisfies readonly (keyof ColumnMapping)[];

export function validateColumnMapping(
  rows: CsvRow[],
  mapping: ColumnMapping
): void {
  for (const field of REQUIRED_MAPPING_KEYS) {
    const header = mapping[field];
    if (typeof header !== "string" || !header.trim()) {
      throw new Error(`Column mapping missing required field: ${field}`);
    }
  }
  if (typeof mapping.description !== "string") {
    throw new Error("Column mapping missing required field: description");
  }
  if (rows.length === 0) return;
  const headers = new Set(Object.keys(rows[0]));
  for (const field of [...REQUIRED_MAPPING_KEYS, "description"] as const) {
    const header = mapping[field].trim();
    if (header && !headers.has(header)) {
      throw new Error(`CSV missing mapped column "${header}" for ${field}`);
    }
  }
  if (mapping.sourceId?.trim() && !headers.has(mapping.sourceId.trim())) {
    throw new Error(
      `CSV missing mapped column "${mapping.sourceId.trim()}" for sourceId`
    );
  }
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

export function rowTransactionFingerprint(
  row: CsvRow,
  mapping: ColumnMapping,
  accountingSigns: boolean
): string {
  const amountCents = accountingSigns
    ? -parseAmountToCents(row[mapping.amount])
    : parseAmountToCents(row[mapping.amount]);
  return [
    normalizeBankDate(row[mapping.date]),
    row[mapping.account].trim(),
    row[mapping.merchant].trim(),
    String(amountCents),
  ].join("|");
}

function fallbackSourceId(fingerprint: string, occurrence: number): string {
  return createHash("sha256")
    .update(`${fingerprint}|${occurrence}`)
    .digest("hex")
    .slice(0, 24);
}

export function transactionFingerprint(m: MappedTransaction): string {
  return [m.date, m.account, m.merchantRaw, String(m.amountUsdCents)].join(
    "|"
  );
}

export function mapRows(
  rows: CsvRow[],
  mapping: ColumnMapping,
  source: string,
  accountingSigns = false
): MappedTransaction[] {
  validateColumnMapping(rows, mapping);
  const out: MappedTransaction[] = [];
  const occurrenceByFingerprint = new Map<string, number>();
  for (const row of rows) {
    const fromColumn = mapping.sourceId
      ? (row[mapping.sourceId] ?? "").trim()
      : "";
    let sourceId: string;
    if (fromColumn) {
      sourceId = fromColumn;
    } else {
      const fingerprint = rowTransactionFingerprint(
        row,
        mapping,
        accountingSigns
      );
      const occurrence = (occurrenceByFingerprint.get(fingerprint) ?? 0) + 1;
      occurrenceByFingerprint.set(fingerprint, occurrence);
      sourceId = fallbackSourceId(fingerprint, occurrence);
    }

    const id = deterministicId(source, sourceId);
    out.push({
      id,
      date: normalizeBankDate(row[mapping.date]),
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

export type SameFileDuplicateGroup = {
  fingerprint: string;
  ids: string[];
};

export function previewImport(
  mapped: MappedTransaction[]
): {
  total: number;
  newCount: number;
  duplicateCount: number;
  duplicates: string[];
  sameFileDuplicateCount: number;
  sameFileDuplicateGroups: SameFileDuplicateGroup[];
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

  const groups = new Map<string, string[]>();
  for (const m of mapped) {
    const fp = transactionFingerprint(m);
    const list = groups.get(fp) ?? [];
    list.push(m.id);
    groups.set(fp, list);
  }
  const sameFileDuplicateGroups: SameFileDuplicateGroup[] = [];
  let sameFileDuplicateCount = 0;
  for (const [fingerprint, ids] of groups) {
    if (ids.length > 1) {
      sameFileDuplicateGroups.push({ fingerprint, ids });
      sameFileDuplicateCount += ids.length;
    }
  }

  return {
    total: mapped.length,
    newCount,
    duplicateCount: duplicates.length,
    duplicates,
    sameFileDuplicateCount,
    sameFileDuplicateGroups,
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
  clearReferenceDateCache();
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