import { monthBounds, mtdEffectiveAsOf } from "@/lib/dates";
import type { LedgerFilters } from "@/lib/ledger-compute";
import { parseMtdMonthFromSearch } from "@/lib/mtd-navigation";
import {
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  MAX_TRANSACTIONS_PAGE_SIZE,
  type TransactionsDateScope,
  isValidTransactionKind,
} from "@/lib/transactions-list-shared";

export type TransactionsReferenceDefaults = {
  year: number;
  month: number;
  asOf: string;
};

export {
  LEDGER_LINE_ORDER_DESC,
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  MAX_TRANSACTIONS_PAGE_SIZE,
  buildTransactionsSearchParams,
  paginateLedgerLines,
  isValidTransactionKind,
  type TransactionsDateScope,
  type PaginatedLedgerLines,
} from "@/lib/transactions-list-shared";

export type TransactionsListQuery = {
  filters: LedgerFilters;
  offset: number;
  limit: number;
  scope: TransactionsDateScope;
};

/**
 * Resolve the ledger date window for the transactions workbench.
 * Priority: explicit start/end dates → year+month (MTD window) → reference month MTD.
 */
export function resolveTransactionsDateScope(
  input: {
    startDate: string | null;
    endDate: string | null;
    year: string | null;
    month: string | null;
    asOf?: string | null;
  },
  reference: TransactionsReferenceDefaults
): TransactionsDateScope | { error: string } {
  const asOf = input.asOf?.trim() || reference.asOf;

  const hasStart = input.startDate != null && input.startDate !== "";
  const hasEnd = input.endDate != null && input.endDate !== "";
  if (hasStart !== hasEnd) {
    return { error: "Provide both startDate and endDate, or omit both." };
  }
  if (hasStart && hasEnd) {
    const startDate = input.startDate!;
    const endDate = input.endDate!;
    if (startDate > endDate) {
      return { error: "startDate must be on or before endDate." };
    }
    const [y, m] = startDate.split("-").map(Number);
    if (!Number.isInteger(y) || !Number.isInteger(m)) {
      return { error: "Invalid startDate." };
    }
    return { year: y, month: m, startDate, endDate, asOf };
  }

  const parsedMonth = parseMtdMonthFromSearch(input.year, input.month);
  if (input.year != null || input.month != null) {
    if (!parsedMonth) {
      return { error: "Invalid year or month query parameter." };
    }
    const { start } = monthBounds(parsedMonth.year, parsedMonth.month);
    const { ledgerEndDate } = mtdEffectiveAsOf(
      parsedMonth.year,
      parsedMonth.month,
      asOf
    );
    return {
      year: parsedMonth.year,
      month: parsedMonth.month,
      startDate: start,
      endDate: ledgerEndDate,
      asOf,
    };
  }

  const { start } = monthBounds(reference.year, reference.month);
  const { ledgerEndDate } = mtdEffectiveAsOf(
    reference.year,
    reference.month,
    reference.asOf
  );
  return {
    year: reference.year,
    month: reference.month,
    startDate: start,
    endDate: ledgerEndDate,
    asOf: reference.asOf,
  };
}

export function parseTransactionsListQuery(
  params: URLSearchParams,
  reference: TransactionsReferenceDefaults
): TransactionsListQuery | { error: string } {
  const scope = resolveTransactionsDateScope(
    {
      startDate: params.get("startDate"),
      endDate: params.get("endDate"),
      year: params.get("year"),
      month: params.get("month"),
      asOf: params.get("asOf"),
    },
    reference
  );
  if ("error" in scope) return scope;

  const kindParam = params.get("kind");
  const kind = kindParam
    ? isValidTransactionKind(kindParam)
      ? kindParam
      : null
    : undefined;
  if (kindParam && kind === null) {
    return { error: "Invalid kind query parameter." };
  }

  const offset = Number(params.get("offset") ?? "0");
  let limit = Number(params.get("limit") ?? String(DEFAULT_TRANSACTIONS_PAGE_SIZE));
  if (!Number.isFinite(offset) || offset < 0 || !Number.isInteger(offset)) {
    return { error: "Invalid offset query parameter." };
  }
  if (!Number.isFinite(limit) || limit < 1 || !Number.isInteger(limit)) {
    return { error: "Invalid limit query parameter." };
  }
  limit = Math.min(limit, MAX_TRANSACTIONS_PAGE_SIZE);

  const filters: LedgerFilters = {
    startDate: scope.startDate,
    endDate: scope.endDate,
    account: params.get("account")?.trim() || undefined,
    bucket: params.get("bucket")?.trim() || undefined,
    kind: kind ?? undefined,
    uncategorizedOnly: params.get("uncategorizedOnly") === "1",
    overriddenOnly: params.get("overriddenOnly") === "1",
    oneOffOnly: params.get("oneOffOnly") === "1",
    search: params.get("search")?.trim() || undefined,
  };

  return { filters, offset, limit, scope };
}