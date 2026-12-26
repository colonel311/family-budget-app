import { describe, expect, it } from "vitest";
import type { BudgetTables } from "@/lib/budget-tables";
import {
  bucketSpendCents,
  buildMtdSnapshotFromTables,
  getEffectiveLedgerFromTables,
  refundNetContextForTables,
} from "@/lib/ledger-compute";

function minimalTables(
  masters: BudgetTables["masters"],
  links: BudgetTables["refundNetLinks"] = [],
  overrides: BudgetTables["overrides"] = []
): BudgetTables {
  return {
    accounts: [
      { id: 1, name: "Chase Sapphire", type: "card" },
      { id: 2, name: "Checking", type: "checking" },
    ],
    masters,
    overrides,
    splits: [],
    rules: [],
    settings: { id: 1, monthlyNetCashTargetCents: 50000 },
    categoryLimits: [
      { id: 1, bucket: "Groceries", monthlyLimitCents: 50000, spendClass: "variable" },
    ],
    recurringBills: [],
    sinkingFunds: [],
    loans: [],
    dismissals: [],
    refundNetLinks: links,
  };
}

describe("ledger refund netting after user confirm", () => {
  it("reduces bucket MTD when refund link is confirmed", () => {
    const groceryOverride = [
      {
        id: 1,
        masterTransactionId: "p1",
        bucket: "Groceries",
        kind: "expense" as const,
        merchantDisplay: null,
        oneOff: false,
        spendClass: null,
        notes: null,
        excluded: false,
        updatedAt: "2025-06-05T00:00:00.000Z",
      },
    ];
    const tables = minimalTables(
      [
        {
          id: "p1",
          date: "2025-06-05",
          account: "Chase Sapphire",
          merchantRaw: "WHOLE FOODS",
          descriptionRaw: "",
          amountUsdCents: -6000,
          source: "manual",
          sourceId: "p1",
          importedAt: "2025-06-05T00:00:00.000Z",
        },
        {
          id: "r1",
          date: "2025-06-10",
          account: "Chase Sapphire",
          merchantRaw: "WHOLE FOODS",
          descriptionRaw: "REFUND",
          amountUsdCents: 6000,
          source: "manual",
          sourceId: "r1",
          importedAt: "2025-06-10T00:00:00.000Z",
        },
      ],
      [
        {
          id: 1,
          refundMasterId: "r1",
          purchaseMasterId: "p1",
          confirmedAt: "2025-06-11T00:00:00.000Z",
        },
      ],
      groceryOverride
    );

    const lines = getEffectiveLedgerFromTables(tables, {
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });

    const snap = buildMtdSnapshotFromTables(tables, 2025, 6, "2025-06-30");
    const groceries = snap.variableBuckets.find((b) => b.bucket === "Groceries");
    expect(groceries?.spentCents).toBe(0);
    const refundNet = refundNetContextForTables(tables, lines);
    expect(bucketSpendCents(lines, "Groceries", refundNet)).toBe(0);
  });

  it("leaves bucket spend gross until link is confirmed", () => {
    const groceryOverride = [
      {
        id: 1,
        masterTransactionId: "p1",
        bucket: "Groceries",
        kind: "expense" as const,
        merchantDisplay: null,
        oneOff: false,
        spendClass: null,
        notes: null,
        excluded: false,
        updatedAt: "2025-06-05T00:00:00.000Z",
      },
    ];
    const tables = minimalTables(
      [
        {
          id: "p1",
          date: "2025-06-05",
          account: "Chase Sapphire",
          merchantRaw: "WHOLE FOODS",
          descriptionRaw: "",
          amountUsdCents: -6000,
          source: "manual",
          sourceId: "p1",
          importedAt: "2025-06-05T00:00:00.000Z",
        },
        {
          id: "r1",
          date: "2025-06-10",
          account: "Chase Sapphire",
          merchantRaw: "WHOLE FOODS",
          descriptionRaw: "REFUND",
          amountUsdCents: 6000,
          source: "manual",
          sourceId: "r1",
          importedAt: "2025-06-10T00:00:00.000Z",
        },
      ],
      [],
      groceryOverride
    );

    const lines = getEffectiveLedgerFromTables(tables, {
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });
    expect(bucketSpendCents(lines, "Groceries")).toBe(6000);
  });
});