import { describe, expect, it } from "vitest";
import {
  amountsWithinTolerance,
  buildMissingRecurringBillProposalKey,
  detectFixedExpenseProposals,
  evaluateMonthlyCadence,
  MISSING_RECURRING_BILL_MERCHANT,
  type CommitmentProposalContext,
  type ProposalLineInput,
} from "./fixed-expense-proposals";
import type { BucketSpendClassContext } from "./spend-class";
import {
  commitmentDemoProposalLines,
  seedCommitmentDemoBuckets,
} from "@/db/seed-commitment-demo";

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

function ctx(
  entries: Record<string, "fixed" | "variable">,
  recurringBillBuckets: string[] = []
): CommitmentProposalContext {
  const bucketCtx: BucketSpendClassContext = {
    byBucket: new Map(Object.entries(entries)),
  };
  return {
    bucketCtx,
    recurringBillBuckets: new Set(recurringBillBuckets),
  };
}

describe("commitment proposal detection", () => {
  it("suggests a recurring bill for committed buckets without bill linkage", () => {
    const lines: ProposalLineInput[] = [];
    for (const m of [1, 2, 3, 4, 5, 6]) {
      lines.push(
        expense({
          date: `2025-${String(m).padStart(2, "0")}-10`,
          merchantRaw: "STREAMING SVC",
          bucket: "Subscriptions",
          amountUsdCents: -1599,
          spendClass: "fixed",
        })
      );
    }
    const proposals = detectFixedExpenseProposals(lines, {
      context: ctx({ Subscriptions: "fixed" }),
    });
    expect(proposals).toHaveLength(1);
    expect(proposals[0].kind).toBe("missing_recurring_bill");
    expect(proposals[0].merchant).toBe("STREAMING SVC");
    expect(proposals[0].typicalAmountCents).toBe(1599);
    expect(proposals[0].proposalKey).toBe(
      buildMissingRecurringBillProposalKey("Subscriptions")
    );
  });

  it("does not propose discretionary buckets even with monthly habits", () => {
    const lines: ProposalLineInput[] = [];
    for (const m of [1, 2, 3, 4, 5, 6]) {
      lines.push(
        expense({
          date: `2025-${String(m).padStart(2, "0")}-22`,
          merchantRaw: "STARBUCKS",
          bucket: "Dining Out",
          amountUsdCents: -680,
        }),
        expense({
          date: `2025-${String(m).padStart(2, "0")}-05`,
          merchantRaw: "COSTCO WHOLESALE",
          bucket: "Groceries",
          amountUsdCents: -8000 - m * 1200,
        })
      );
    }
    const proposals = detectFixedExpenseProposals(lines, {
      context: ctx({
        "Dining Out": "variable",
        Groceries: "variable",
      }),
    });
    expect(proposals).toHaveLength(0);
  });

  it("skips committed buckets that already have recurring bills", () => {
    const lines = [1, 2, 3].map((m) =>
      expense({
        date: `2025-0${m}-10`,
        merchantRaw: "COMCAST",
        bucket: "Internet",
        amountUsdCents: -8999,
        spendClass: "fixed",
      })
    );
    const proposals = detectFixedExpenseProposals(lines, {
      context: ctx({ Internet: "fixed" }, ["Internet"]),
    });
    expect(proposals).toHaveLength(0);
  });

  it("does not reclassify merchants from cadence alone in variable buckets", () => {
    const lines = [1, 2, 3, 4].map((m) =>
      expense({
        date: `2025-0${m}-02`,
        merchantRaw: "STATE FARM",
        bucket: "Auto Insurance",
        amountUsdCents: -14200,
        spendClass: "variable",
      })
    );
    expect(
      detectFixedExpenseProposals(lines, {
        context: ctx({ "Auto Insurance": "variable" }),
      })
    ).toHaveLength(0);
    expect(
      detectFixedExpenseProposals(lines, {
        context: ctx({ "Auto Insurance": "fixed" }, []),
      })
    ).toHaveLength(1);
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

  it("uses stable proposal keys for missing bills", () => {
    expect(buildMissingRecurringBillProposalKey("Utilities")).toContain(
      MISSING_RECURRING_BILL_MERCHANT
    );
  });

  it("seed commitment demo buckets yield at least five proposals at minConfidence 0.5", () => {
    expect(seedCommitmentDemoBuckets.length).toBeGreaterThanOrEqual(5);
    const bucketCtx: BucketSpendClassContext = {
      byBucket: new Map(
        seedCommitmentDemoBuckets.map((d) => [d.bucket, "fixed"] as const)
      ),
    };
    const lines: ProposalLineInput[] = commitmentDemoProposalLines(2025).map(
      (row, i) =>
        expense({
          masterId: `demo-${i}`,
          date: row.date,
          merchantRaw: row.merchantRaw,
          bucket: row.bucket,
          amountUsdCents: row.amountUsdCents,
          spendClass: "fixed",
        })
    );
    const proposals = detectFixedExpenseProposals(lines, {
      minConfidence: 0.5,
      context: { bucketCtx, recurringBillBuckets: new Set() },
    });
    expect(proposals.length).toBeGreaterThanOrEqual(5);
    for (const p of proposals) {
      expect(p.kind).toBe("missing_recurring_bill");
      expect(p.confidence).toBeGreaterThanOrEqual(0.5);
    }
  });
});