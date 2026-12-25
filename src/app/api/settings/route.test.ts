import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, getDb } from "@/db/client";
import { budgetSettings } from "@/db/schema";
import {
  migrateFreshDb,
  removeDbArtifacts,
  seedIsolatedDb,
} from "@/test/isolated-db";
import { GET, PUT } from "./route";

const testDb = path.join(process.cwd(), "data", "test-settings-api.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
});

afterAll(() => {
  closeDatabase();
  removeDbArtifacts(testDb);
});

beforeEach(() => {
  migrateFreshDb(testDb);
  seedIsolatedDb();
});

describe("/api/settings", () => {
  it("GET returns settings payload including accounts", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.settings).toBeDefined();
    expect(Array.isArray(body.accounts)).toBe(true);
    expect(body.dataInfo.databaseExists).toBe(true);
  });

  it("PUT rejects invalid JSON", async () => {
    const res = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: "not-json",
        headers: { "Content-Type": "application/json" },
      })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid JSON/);
  });

  it("PUT rejects invalid recurring bill day", async () => {
    const res = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recurringBills: [
            {
              name: "Bad",
              bucket: "Utilities",
              expectedAmountCents: 100,
              expectedDayOfMonth: 32,
            },
          ],
        }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("PUT persists monthlyNetCashTargetCents", async () => {
    const res = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyNetCashTargetCents: 12_345_67 }),
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);

    const row = getDb().select().from(budgetSettings).get();
    expect(row?.monthlyNetCashTargetCents).toBe(12_345_67);
  });
});