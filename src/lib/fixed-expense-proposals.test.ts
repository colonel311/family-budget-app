import { describe, expect, it } from "vitest";
import {
  amountsWithinTolerance,
  detectFixedExpenseProposals,
  evaluateMonthlyCadence,
  type ProposalLineInput,
} from "./fixed-expense-proposals";

function expense(
  partial: Partial<ProposalLineInput> & {
    date: string;
    amountUsdCents: number;
    merchantRaw: string;
    bucket: string;
  }
): ProposalLineInput {
  return {
    masterId: partial.masterId ?? `m-${partial.date}`,
    merchantDisplay: partial.merchantDisplay ?? partial.merchantRaw,
    merchantRaw: partial.merchantRaw,
    bucket: partial.bucket,
    date: partial.date,
    amountUsdCents: partial.amountUsdCents,
    kind: "expense",
    excluded: false,
    oneOff: false,
    spendClass: partial.spendClass ?? "variable",
    ...partial,
  };
}

describe("fixed expense proposal detection", () => {
  it("proposes stable monthly charges", () => {
    const lines: ProposalLineInput[] = [];
    for (const m of [1, 2, 3, 4, 5, 6]) {
      lines.push(
        expense({
          date: `2025-${String(m).padStart(2, "0")}-10`,
          merchantRaw: "STREAMING SVC",
          bucket: "Subscriptions",
          amountUsdCents: -1599,
        })
      );
    }
    const proposals = detectFixedExpenseProposals(lines);
    expect(proposals).toHaveLength(1);
    expect(proposals[0].merchant).toBe("STREAMING SVC");
    expect(proposals[0].typicalAmountCents).toBe(1599);
    expect(proposals[0].typicalDayOfMonth).toBe(10);
    expect(proposals[0].confidence).toBeGreaterThanOrEqual(0.5);
  });

  it("does not propose variable grocery spend", () => {
    const lines: ProposalLineInput[] = [];
    for (const m of [1, 2, 3, 4, 5, 6]) {
      lines.push(
        expense({
          date: `2025-${String(m).padStart(2, "0")}-05`,
          merchantRaw: "COSTCO WHOLESALE",
          bucket: "Groceries",
          amountUsdCents: -8000 - m * 1200,
        })
      );
    }
    const proposals = detectFixedExpenseProposals(lines);
    expect(proposals).toHaveLength(0);
  });

  it("requires at least three distinct months", () => {
    const lines = [1, 2].map((m) =>
      expense({
        date: `2025-0${m}-03`,
        merchantRaw: "GYM",
        bucket: "Fitness",
        amountUsdCents: -4500,
      })
    );
    expect(detectFixedExpenseProposals(lines)).toHaveLength(0);
  });

  it("skips lines already classified as fixed", () => {
    const lines = [1, 2, 3, 4].map((m) =>
      expense({
        date: `2025-0${m}-02`,
        merchantRaw: "STATE FARM",
        bucket: "Auto Insurance",
        amountUsdCents: -14200,
        spendClass: "fixed",
      })
    );
    expect(detectFixedExpenseProposals(lines)).toHaveLength(0);
  });

  it("amount tolerance uses max(5%, $5)", () => {
    expect(amountsWithinTolerance([10000, 10050, 9960])).toBe(true);
    expect(amountsWithinTolerance([10000, 10050, 11200])).toBe(false);
    expect(amountsWithinTolerance([800, 830])).toBe(true);
    expect(amountsWithinTolerance([800, 820, 1500])).toBe(false);
  });

  it("cadence accepts day-of-month clustering or ~monthly gaps", () => {
    expect(
      evaluateMonthlyCadence([
        "2025-01-10",
        "2025-02-10",
        "2025-03-11",
        "2025-04-10",
      ]).ok
    ).toBe(true);
    expect(
      evaluateMonthlyCadence([
        "2025-01-01",
        "2025-02-01",
        "2025-03-02",
        "2025-04-01",
      ]).ok
    ).toBe(true);
    expect(
      evaluateMonthlyCadence(["2025-01-05", "2025-01-20", "2025-02-01"]).ok
    ).toBe(false);
  });
});