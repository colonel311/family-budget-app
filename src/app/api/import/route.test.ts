import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import { migrateFreshDb, removeDbArtifacts } from "@/test/isolated-db";
import { POST } from "./route";

const testDb = path.join(process.cwd(), "data", "test-import-api.db");

const csv = `Date,Account,Merchant,Description,Amount
12/01/2025,Chase,COFFEE SHOP,Latte,-5.00
12/01/2025,Chase,COFFEE SHOP,Latte again,-5.00`;

const mapping = {
  date: "Date",
  account: "Account",
  merchant: "Merchant",
  description: "Description",
  amount: "Amount",
};

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
});

afterAll(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
});

beforeEach(() => {
  migrateFreshDb(testDb);
});

describe("/api/import", () => {
  it("dryRun previews same-file duplicates without inserting", async () => {
    const res = await POST(
      new Request("http://localhost/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, mapping, dryRun: true }),
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.preview.sameFileDuplicateCount).toBe(2);
    expect(body.preview.newCount).toBe(2);
    expect(getDb().select().from(masterTransactions).all()).toHaveLength(0);
  });

  it("commits both same-day duplicate rows (no silent drop)", async () => {
    const res = await POST(
      new Request("http://localhost/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, mapping }),
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.inserted).toBe(2);
    expect(body.result.skipped).toBe(0);
    expect(getDb().select().from(masterTransactions).all()).toHaveLength(2);
  });

  it("returns 400 for invalid mapping JSON in form upload", async () => {
    const form = new FormData();
    form.set("csv", csv);
    form.set("mapping", "{ not json");
    const res = await POST(
      new Request("http://localhost/api/import", {
        method: "POST",
        body: form,
      })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid mapping JSON/);
  });
});