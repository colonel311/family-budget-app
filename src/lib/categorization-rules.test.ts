import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";

const testDb = path.join(process.cwd(), "data", "test-rules.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
});

afterAll(() => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
});

describe("categorization rules", () => {
  it("creates, lists, updates, and deletes rules with lowercase patterns", async () => {
    const {
      createCategorizationRule,
      listCategorizationRules,
      updateCategorizationRule,
      deleteCategorizationRule,
      loadRuleRows,
    } = await import("./categorization-rules");

    const created = createCategorizationRule({
      pattern: "  STARBUCKS ",
      matchField: "merchant",
      bucket: "Dining Out",
      kind: "expense",
      priority: 10,
    });
    expect(created.pattern).toBe("starbucks");
    expect(listCategorizationRules()).toHaveLength(1);

    const updated = updateCategorizationRule(created.id, {
      priority: 5,
      bucket: "Coffee",
    });
    expect(updated?.priority).toBe(5);
    expect(updated?.bucket).toBe("Coffee");

    expect(loadRuleRows()[0].pattern).toBe("starbucks");

    expect(deleteCategorizationRule(created.id)).toBe(true);
    expect(listCategorizationRules()).toHaveLength(0);
  });

  it("applies rules at ledger read time without retroactive overrides", async () => {
    const { getEffectiveLedger } = await import("./ledger");
    const { createCategorizationRule } = await import("./categorization-rules");
    const { getMasterById, upsertOverride } = await import("./overrides");

    execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });

    const before = getEffectiveLedger({ search: "COSTCO" })[0];
    expect(before.bucket).toBe("Groceries");

    createCategorizationRule({
      pattern: "costco wholesale",
      matchField: "merchant",
      bucket: "Bulk",
      kind: "expense",
      priority: 1,
    });

    const afterRule = getEffectiveLedger({ search: "COSTCO" })[0];
    expect(afterRule.bucket).toBe("Bulk");

    upsertOverride({
      masterTransactionId: afterRule.masterId,
      bucket: "Override Bucket",
    });
    const withOverride = getEffectiveLedger({ search: "COSTCO" })[0];
    expect(withOverride.bucket).toBe("Override Bucket");

    const master = getMasterById(afterRule.masterId)!;
    expect(master.merchantRaw).toContain("COSTCO");
  });
});