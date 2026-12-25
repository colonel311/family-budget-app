import type { TransactionKind } from "@/db/schema";
import type { EffectiveLine } from "@/lib/ledger-compute";
import type { LedgerFilters } from "@/lib/ledger-compute";

/** Newest date first, then stable tie-break on master id (see getEffectiveLedgerFromTables). */
export const LEDGER_LINE_ORDER_DESC =
  "date descending, then masterId ascending";

export const DEFAULT_TRANSACTIONS_PAGE_SIZE = 50;
export const MAX_TRANSACTIONS_PAGE_SIZE = 200;

const VALID_KINDS: TransactionKind[] = [
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
];

export type TransactionsDateScope = {
  year: number;
  month: number;
  startDate: string;
  endDate: string;
  /** As-of date used to clamp MTD end inside the selected month. */
  asOf: string;
};

export type PaginatedLedgerLines = {
  transactions: EffectiveLine[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
};

export function isValidTransactionKind(
  value: string | null
): value is TransactionKind {
  return value != null && (VALID_KINDS as string[]).includes(value);
}

export function paginateLedgerLines(
  lines: EffectiveLine[],
  offset: number,
  limit: number
): PaginatedLedgerLines {
  const total = lines.length;
  const transactions = lines.slice(offset, offset + limit);
  return {
    transactions,
    total,
    offset,
    limit,
    hasMore: offset + transactions.length < total,
  };
}

export function buildTransactionsSearchParams(input: {
  scope: TransactionsDateScope;
  filters: Omit<LedgerFilters, "startDate" | "endDate">;
  offset: number;
  limit: number;
  /** When true, write year/month instead of explicit dates (shareable MTD-style links). */
  useYearMonth?: boolean;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (input.useYearMonth) {
    params.set("year", String(input.scope.year));
    params.set("month", String(input.scope.month));
  } else {
    params.set("startDate", input.scope.startDate);
    params.set("endDate", input.scope.endDate);
  }
  const { filters } = input;
  if (filters.account) params.set("account", filters.account);
  if (filters.bucket) params.set("bucket", filters.bucket);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.uncategorizedOnly) params.set("uncategorizedOnly", "1");
  if (filters.overriddenOnly) params.set("overriddenOnly", "1");
  if (filters.oneOffOnly) params.set("oneOffOnly", "1");
  if (filters.search) params.set("search", filters.search);
  if (input.offset > 0) params.set("offset", String(input.offset));
  if (input.limit !== DEFAULT_TRANSACTIONS_PAGE_SIZE) {
    params.set("limit", String(input.limit));
  }
  return params;
}