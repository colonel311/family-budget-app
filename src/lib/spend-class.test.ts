import { describe, expect, it } from "vitest";
import {
  isClassifiableExpense,
  isDiscretionarySpendBucket,
  resolveBucketSpendClass,
  resolveTransactionSpendClass,
  spendClassLabel,
  type BucketSpendClassContext,
} from "./spend-class";

function ctx(entries: Record<string, "fixed" | "variable">): BucketSpendClassContext {
  return { byBucket: new Map(Object.entries(entries)) };
}

describe("spend class rules", () => {
  it("defaults unknown buckets to variable", () => {
    const empty = ctx({});
    expect(resolveBucketSpendClass("Uncategorized", empty)).toBe("variable");
  });

  it("honors explicit bucket metadata", () => {
    const map = ctx({
      Groceries: "variable",
      "Auto Loan": "fixed",
    });
    expect(resolveBucketSpendClass("Groceries", map)).toBe("variable");
    expect(resolveBucketSpendClass("Auto Loan", map)).toBe("fixed");
  });

  it("classifies only negative expense lines", () => {
    expect(
      isClassifiableExpense({
        bucket: "Groceries",
        kind: "expense",
        amountUsdCents: -100,
        excluded: false,
      })
    ).toBe(true);
    expect(
      isClassifiableExpense({
        bucket: "Groceries",
        kind: "income",
        amountUsdCents: 100,
        excluded: false,
      })
    ).toBe(false);
    expect(
      isClassifiableExpense({
        bucket: "Groceries",
        kind: "transfer",
        amountUsdCents: -100,
        excluded: false,
      })
    ).toBe(false);
  });

  it("labels fixed as committed and variable as discretionary", () => {
    expect(spendClassLabel("fixed")).toBe("Committed");
    expect(spendClassLabel("variable")).toBe("Discretionary");
  });

  it("treats variable buckets as discretionary for proposal gating", () => {
    const map = ctx({ "Dining Out": "variable", Utilities: "fixed" });
    expect(isDiscretionarySpendBucket("Dining Out", map)).toBe(true);
    expect(isDiscretionarySpendBucket("Utilities", map)).toBe(false);
  });

  it("applies per-transaction override before bucket default", () => {
    const map = ctx({ Medical: "fixed" });
    const line = {
      bucket: "Medical",
      kind: "expense",
      amountUsdCents: -5000,
      excluded: false,
      spendClassOverride: "variable" as const,
    };
    expect(resolveTransactionSpendClass(line, map)).toBe("variable");
    expect(
      resolveTransactionSpendClass(
        { ...line, spendClassOverride: undefined },
        map
      )
    ).toBe("fixed");
  });
});