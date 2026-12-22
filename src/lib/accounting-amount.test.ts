import { describe, expect, it } from "vitest";
import {
  accountingCentsToLedger,
  parseAccountingInputToLedgerCents,
  validateAccountingInput,
} from "./accounting-amount";

describe("accounting amounts", () => {
  it("maps expense positive to ledger negative", () => {
    expect(parseAccountingInputToLedgerCents("42.50")).toBe(-4250);
  });

  it("maps income negative to ledger positive", () => {
    expect(parseAccountingInputToLedgerCents("-4850")).toBe(485000);
  });

  it("validates signs by kind", () => {
    expect(validateAccountingInput("expense", 1000)).toBeNull();
    expect(validateAccountingInput("expense", -1000)).not.toBeNull();
    expect(validateAccountingInput("income", -1000)).toBeNull();
    expect(validateAccountingInput("income", 1000)).not.toBeNull();
  });

});