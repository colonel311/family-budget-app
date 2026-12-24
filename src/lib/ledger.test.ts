import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const testDb = path.join(process.cwd(), "data", "test-ledger.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
  execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });
});

afterAll(() => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
});

describe("ledger invariants", () => {
  it("never mutates master rows when applying overrides", async () => {
    const { getMasterById, upsertOverride, assertMasterImmutable } =
      await import("./overrides");
    const { getEffectiveLedger, accrualSpendCents } = await import("./ledger");

    const lines = getEffectiveLedger({ search: "COSTCO" });
    const line = lines[0];
    expect(line).toBeDefined();
    const before = getMasterById(line.masterId)!;
    upsertOverride({
      masterTransactionId: line.masterId,
      bucket: "Groceries",
      kind: "expense",
      merchantDisplay: "Costco (edited)",
      oneOff: false,
    });
    assertMasterImmutable(line.masterId, before);
    const afterLines = getEffectiveLedger({ search: "Costco (edited)" });
    expect(afterLines[0].merchantDisplay).toBe("Costco (edited)");
    expect(accrualSpendCents(getEffectiveLedger())).toBeTruthy();
  });

  it("enforces split sums equal master amount", async () => {
    const { getMasterById, replaceSplits, resetOverride } = await import(
      "./overrides"
    );
    const { getEffectiveLedger } = await import("./ledger");
    const line = getEffectiveLedger({ search: "TARGET" })[0];
    const master = getMasterById(line.masterId)!;
    const half = Math.floor(master.amountUsdCents / 2);
    const rest = master.amountUsdCents - half;
    replaceSplits(line.masterId, [
      { bucket: "Household", kind: "expense", amountUsdCents: half },
      { bucket: "Dining Out", kind: "expense", amountUsdCents: rest },
    ]);
    const splitLines = getEffectiveLedger({
      search: line.merchantRaw,
    }).filter((l) => l.masterId === line.masterId);
    expect(splitLines).toHaveLength(2);
    const sum = splitLines.reduce((a, l) => a + l.amountUsdCents, 0);
    expect(sum).toBe(master.amountUsdCents);
    expect(() =>
      replaceSplits(line.masterId, [
        { bucket: "Household", kind: "expense", amountUsdCents: half },
        { bucket: "Dining Out", kind: "expense", amountUsdCents: half - 1 },
      ])
    ).toThrow();
    resetOverride(line.masterId);
  });

  it("excludes cc payments and transfers from accrual spend", async () => {
    const { getEffectiveLedger, accrualSpendCents } = await import("./ledger");
    const year = 2025;
    const lines = getEffectiveLedger({
      startDate: `${year}-06-01`,
      endDate: `${year}-06-30`,
    });
    const transfers = lines.filter((l) => l.kind === "transfer");
    const cc = lines.filter((l) => l.kind === "cc_payment");
    expect(transfers.length).toBeGreaterThan(0);
    expect(cc.length).toBeGreaterThan(0);
  const accrualLines = lines.filter(
    (l) =>
      !l.excluded &&
      l.kind !== "transfer" &&
      l.kind !== "cc_payment" &&
      l.kind !== "income" &&
      (l.kind === "expense"
        ? l.amountUsdCents < 0
        : l.kind === "refund_offset")
  );
    const manual = Math.abs(
      accrualLines.reduce((a, l) => a + l.amountUsdCents, 0)
    );
    expect(Math.abs(accrualSpendCents(lines))).toBe(manual);
    const transferSpend = transfers.reduce((a, l) => a + l.amountUsdCents, 0);
    expect(transferSpend).not.toBe(0);
  });

  it("tags recurring bill spend as fixed and bucket limits as variable", async () => {
    const { getEffectiveLedger } = await import("./ledger");
    const lines = getEffectiveLedger({
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });
    const comcast = lines.find((l) => l.merchantRaw.includes("COMCAST"));
    const costco = lines.find((l) => l.merchantRaw.includes("COSTCO"));
    expect(comcast?.spendClass).toBe("fixed");
    expect(costco?.spendClass).toBe("variable");
  });

  it("exposes fixed vs variable MTD totals from ledger classification", async () => {
    const { buildMtdSnapshot, spendClassTotalCents, getEffectiveLedger } =
      await import("./ledger");
    const snap = buildMtdSnapshot(2025, 6, "2025-06-30");
    const lines = getEffectiveLedger({
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });
    expect(snap.fixedSpendMtdCents).toBe(spendClassTotalCents(lines, "fixed"));
    expect(snap.variableSpendMtdCents).toBe(
      spendClassTotalCents(lines, "variable")
    );
    expect(snap.fixedSpendMtdCents).toBeGreaterThan(0);
    expect(snap.variableSpendMtdCents).toBeGreaterThan(0);
  });

  it("does not propose discretionary dining or grocery merchants from seed", async () => {
    const { getFixedExpenseProposals } = await import("./classification-proposals");
    const proposals = getFixedExpenseProposals(0);
    for (const p of proposals) {
      expect(p.bucket).not.toBe("Dining Out");
      expect(p.bucket).not.toBe("Groceries");
      expect(p.merchant.toLowerCase()).not.toMatch(/starbucks|chipotle|costco/);
    }
  });

  it("seed exposes at least five missing recurring bill proposals at minConfidence 0.5", async () => {
    const { getFixedExpenseProposals } = await import("./classification-proposals");
    const { seedCommitmentDemoBuckets } = await import("@/db/seed-commitment-demo");
    const proposals = getFixedExpenseProposals(0.5);
    expect(proposals.length).toBeGreaterThanOrEqual(5);
    const demoBuckets = new Set(seedCommitmentDemoBuckets.map((d) => d.bucket));
    const fromDemo = proposals.filter((p) => demoBuckets.has(p.bucket));
    expect(fromDemo.length).toBe(seedCommitmentDemoBuckets.length);
    for (const p of fromDemo) {
      expect(p.kind).toBe("missing_recurring_bill");
    }
  });

  it("historical month MTD uses selected month-end, not today's day-of-month", async () => {
    const { buildMtdSnapshot } = await import("./ledger");
    const snap = buildMtdSnapshot(2025, 6, "2025-12-24");
    expect(snap.asOf).toBe("2025-06-30");
    expect(snap.variableBuckets[0]?.pctElapsed).toBe(100);
    const internet = snap.recurringBills.find((b) => b.bucket === "Internet");
    expect(internet?.status).toBe("paid");
    const duke = snap.recurringBills.find((b) => b.bucket === "Utilities");
    expect(duke?.status).toBe("paid");
  });

  it("recurring bill paid detection ignores unrelated bucket spend", async () => {
    const { recurringBillPaidCents, getEffectiveLedger } = await import(
      "./ledger"
    );
    const lines = getEffectiveLedger({
      startDate: "2025-06-01",
      endDate: "2025-06-30",
    });
    const internetPaid = recurringBillPaidCents(lines, "Internet", 8999);
    expect(internetPaid).toBe(8999);
    const groceriesNoise = recurringBillPaidCents(lines, "Groceries", 8999);
    expect(groceriesNoise).toBe(0);
  });

  it("reconciles MTD dashboard buckets with ledger", async () => {
    const { buildMtdSnapshot, reconcileTotals, getEffectiveLedger, bucketSpendCents } =
      await import("./ledger");
    const snap = buildMtdSnapshot(2025, 6, "2025-06-30");
    const start = "2025-06-01";
    const lines = getEffectiveLedger({ startDate: start, endDate: "2025-06-30" });
    for (const b of snap.variableBuckets) {
      expect(bucketSpendCents(lines, b.bucket)).toBe(b.spentCents);
    }
    const rec = reconcileTotals(2025, 6, "2025-06-30");
    expect(rec.match).toBe(true);
  });
});