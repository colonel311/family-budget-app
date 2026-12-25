import { describe, expect, it } from "vitest";
import type { BudgetTables } from "@/lib/budget-tables";
import {
  buildEffectiveCategoryLimits,
  discoverHouseholdExpenseBuckets,
  expectedCommittedBucketCents,
  isHouseholdExpenseBucket,
} from "@/lib/category-limits-compute";
import type { EffectiveLine } from "@/lib/ledger-compute";

function emptyTables(overrides: Partial<BudgetTables> = {}): BudgetTables {
  return {
    accounts: [],
    masters: [],
    overrides: [],
    splits: [],
    rules: [],
    settings: { id: 1, monthlyNetCashTargetCents: 0 },
    categoryLimits: [],
    recurringBills: [],
    sinkingFunds: [],
    loans: [],
    dismissals: [],
    refundNetLinks: [],
    ...overrides,
  };
}

function expenseLine(
  partial: Partial<EffectiveLine> & Pick<EffectiveLine, "bucket">
): EffectiveLine {
  return {
    masterId: "m1",
    splitId: null,
    date: "2025-06-01",
    account: "Checking",
    merchantRaw: "Shop",
    descriptionRaw: "",
    merchantDisplay: "Shop",
    amountUsdCents: -1000,
    bucket: partial.bucket,
    kind: "expense",
    oneOff: false,
    excluded: false,
    notes: null,
    hasOverride: false,
    hasSplits: false,
    source: "manual",
    sourceId: "1",
    spendClass: "variable",
    ...partial,
  };
}

describe("category limits from household data", () => {
  it("excludes system buckets from household discovery", () => {
    expect(isHouseholdExpenseBucket("Groceries")).toBe(true);
    expect(isHouseholdExpenseBucket("Uncategorized")).toBe(false);
    expect(isHouseholdExpenseBucket("Income")).toBe(false);
  });

  it("discovers expense buckets from ledger lines", () => {
    const buckets = discoverHouseholdExpenseBuckets([
      expenseLine({ bucket: "Groceries" }),
      expenseLine({ bucket: "Pet Supplies" }),
      expenseLine({ bucket: "Uncategorized" }),
    ]);
    expect(buckets).toEqual(["Groceries", "Pet Supplies"]);
  });

  it("merges ledger buckets into effective limits with spend class", () => {
    const tables = emptyTables({
      categoryLimits: [
        {
          id: 1,
          bucket: "Groceries",
          monthlyLimitCents: 50_000,
          spendClass: "variable",
        },
      ],
      masters: [
        {
          id: "t1",
          date: "2025-06-01",
          account: "Checking",
          merchantRaw: "PETCO",
          descriptionRaw: "",
          amountUsdCents: -2000,
          source: "manual",
          sourceId: "1",
          importedAt: "",
        },
      ],
      rules: [
        {
          id: 1,
          pattern: "petco",
          matchField: "merchant",
          bucket: "Pet Supplies",
          kind: "expense",
          priority: 50,
        },
      ],
    });

    const limits = buildEffectiveCategoryLimits(tables);
    const pet = limits.find((l) => l.bucket === "Pet Supplies");
    expect(pet).toBeDefined();
    expect(pet?.spendClass).toBe("variable");
    expect(pet?.id).toBe(0);
    expect(pet?.monthlyLimitCents).toBe(0);
  });

  it("prefers recurring bill amount for committed expected cents", () => {
    const tables = emptyTables({
      categoryLimits: [
        {
          id: 1,
          bucket: "Internet",
          monthlyLimitCents: 10_000,
          spendClass: "fixed",
        },
      ],
      recurringBills: [
        {
          id: 1,
          name: "ISP",
          bucket: "Internet",
          expectedAmountCents: 8999,
          expectedDayOfMonth: 10,
        },
      ],
    });
    expect(expectedCommittedBucketCents(tables, "Internet")).toBe(8999);
  });
});

describe("MTD fixed buckets", () => {
  it("includes fixedBuckets on snapshot with expected totals", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { execSync } = await import("node:child_process");
    const testDb = path.join(process.cwd(), "data", "test-fba36-mtd.db");
    if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
    process.env.DATABASE_URL = testDb;
    execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
    execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });

    const { buildMtdSnapshot } = await import("./ledger");
    const snap = buildMtdSnapshot(2025, 6, "2025-06-30");
    expect(snap.fixedBuckets.length).toBeGreaterThan(0);
    const internet = snap.fixedBuckets.find((b) => b.bucket === "Internet");
    expect(internet?.expectedCents).toBe(8999);
    expect(internet?.spentCents).toBeGreaterThan(0);

    fs.unlinkSync(testDb);
  });
});