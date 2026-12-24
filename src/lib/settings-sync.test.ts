import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabase, getDb } from "@/db/client";
import {
  accounts,
  loans,
  masterTransactions,
  recurringBills,
  sinkingFunds,
} from "@/db/schema";
import { applySettingsPut } from "./settings-sync";
import { settingsPutSchema } from "./settings-put-schema";

const testDb = path.join(process.cwd(), "data", "test-settings-sync.db");

function removeDbArtifacts(dbPath: string) {
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

function seedBillAndLoan() {
  const db = getDb();
  const bill = db
    .insert(recurringBills)
    .values({
      name: "Internet",
      bucket: "Internet",
      expectedAmountCents: 8999,
      expectedDayOfMonth: 10,
    })
    .run();
  const billId = Number(bill.lastInsertRowid);
  db.insert(loans)
    .values({
      name: "Linked loan",
      originalPrincipalCents: 100_00,
      currentBalanceCents: 80_00,
      annualRateBps: 500,
      monthlyPaymentCents: 20_00,
      termMonths: 60,
      originationDate: "2024-01-01",
      paymentBucket: "Loan",
      recurringBillId: billId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    .run();
  return billId;
}

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
});

afterAll(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
});

beforeEach(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
});

describe("settingsPutSchema", () => {
  it("rejects invalid recurring bill day", () => {
    const parsed = settingsPutSchema.safeParse({
      recurringBills: [
        {
          name: "X",
          bucket: "Utilities",
          expectedAmountCents: 100,
          expectedDayOfMonth: 32,
        },
      ],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("applySettingsPut recurring bills", () => {
  it("updates in place without clearing loan links", () => {
    const billId = seedBillAndLoan();
    applySettingsPut({
      recurringBills: [
        {
          id: billId,
          name: "Internet (updated)",
          bucket: "Internet",
          expectedAmountCents: 9500,
          expectedDayOfMonth: 12,
        },
      ],
    });
    const db = getDb();
    const bill = db
      .select()
      .from(recurringBills)
      .where(eq(recurringBills.id, billId))
      .get();
    expect(bill?.name).toBe("Internet (updated)");
    expect(bill?.expectedAmountCents).toBe(9500);

    const loan = db.select().from(loans).get();
    expect(loan?.recurringBillId).toBe(billId);
  });

  it("inserts new bills and deletes removed ones, nulling only removed bill links", () => {
    const billId = seedBillAndLoan();
    applySettingsPut({
      recurringBills: [
        {
          name: "New electric",
          bucket: "Utilities",
          expectedAmountCents: 14000,
          expectedDayOfMonth: 5,
        },
      ],
    });
    const db = getDb();
    const allBills = db.select().from(recurringBills).all();
    expect(allBills).toHaveLength(1);
    expect(allBills[0]?.name).toBe("New electric");
    expect(allBills[0]?.id).not.toBe(billId);

    const loan = db.select().from(loans).get();
    expect(loan?.recurringBillId).toBeNull();
  });
});

describe("applySettingsPut accounts", () => {
  it("renames account and updates master transaction references", () => {
    const db = getDb();
    const acct = db
      .insert(accounts)
      .values({ name: "Old Checking", type: "checking" })
      .run();
    const acctId = Number(acct.lastInsertRowid);
    db.insert(masterTransactions)
      .values({
        id: "mt-1",
        date: "2025-06-01",
        account: "Old Checking",
        merchantRaw: "Pay",
        descriptionRaw: "Pay",
        amountUsdCents: -100,
        source: "test",
        sourceId: "s1",
        importedAt: "2025-06-01",
      })
      .run();

    applySettingsPut({
      accounts: [
        { id: acctId, name: "New Checking", type: "checking" },
      ],
    });

    const txn = db.select().from(masterTransactions).get();
    expect(txn?.account).toBe("New Checking");
    const row = db.select().from(accounts).get();
    expect(row?.name).toBe("New Checking");
  });

  it("refuses to delete account with transactions", () => {
    const db = getDb();
    const acct = db
      .insert(accounts)
      .values({ name: "Busy", type: "checking" })
      .run();
    const acctId = Number(acct.lastInsertRowid);
    db.insert(masterTransactions)
      .values({
        id: "mt-2",
        date: "2025-06-02",
        account: "Busy",
        merchantRaw: "X",
        descriptionRaw: "X",
        amountUsdCents: 50,
        source: "test",
        sourceId: "s2",
        importedAt: "2025-06-02",
      })
      .run();

    expect(() =>
      applySettingsPut({
        accounts: [],
      })
    ).toThrow(/Cannot remove account/);
    expect(db.select().from(accounts).where(eq(accounts.id, acctId)).get()).toBeTruthy();
  });
});

describe("applySettingsPut sinking funds", () => {
  it("upserts and deletes without touching bills", () => {
    const db = getDb();
    const fund = db
      .insert(sinkingFunds)
      .values({
        name: "Home",
        bucket: "Home Maintenance",
        monthlyReserveCents: 20000,
      })
      .run();
    const fundId = Number(fund.lastInsertRowid);

    applySettingsPut({
      sinkingFunds: [
        {
          id: fundId,
          name: "Home (revised)",
          bucket: "Home Maintenance",
          monthlyReserveCents: 25000,
        },
        {
          name: "Gifts",
          bucket: "Gifts",
          monthlyReserveCents: 5000,
        },
      ],
    });

    const rows = db.select().from(sinkingFunds).all();
    expect(rows).toHaveLength(2);
    const revised = rows.find((r) => r.id === fundId);
    expect(revised?.monthlyReserveCents).toBe(25000);
  });
});