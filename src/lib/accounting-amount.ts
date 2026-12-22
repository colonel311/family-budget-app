import type { TransactionKind } from "@/db/schema";
import { parseUsdToCents } from "@/lib/money";

/**
 * Input convention (accounting): expenses/debits positive, income/credits negative.
 * Ledger convention (cash): inflows positive, outflows negative.
 */
export function accountingCentsToLedger(accountingCents: number): number {
  return -accountingCents;
}

export function parseAccountingInputToLedgerCents(value: string): number {
  return accountingCentsToLedger(parseUsdToCents(value));
}

export function validateAccountingInput(
  kind: TransactionKind,
  accountingCents: number
): string | null {
  if (kind === "income") {
    if (accountingCents > 0) {
      return "Income uses credit (negative) amounts in accounting input — e.g. -4850.00";
    }
    return null;
  }
  if (kind === "expense" || kind === "cc_payment") {
    if (accountingCents < 0) {
      return "Expenses use debit (positive) amounts — e.g. 42.50";
    }
    return null;
  }
  if (kind === "transfer" && accountingCents === 0) {
    return "Enter a non-zero amount";
  }
  return null;
}