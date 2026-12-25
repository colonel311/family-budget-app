import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@/db/client";
import {
  migrateFreshDb,
  removeDbArtifacts,
  seedIsolatedDb,
} from "@/test/isolated-db";
import { GET } from "./route";

const testDb = path.join(process.cwd(), "data", "test-accounts-api.db");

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

describe("/api/accounts", () => {
  it("GET returns seeded accounts with types", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accounts.length).toBeGreaterThan(0);
    expect(body.accounts[0]).toMatchObject({
      name: expect.any(String),
      type: expect.stringMatching(/checking|card|savings/),
    });
  });
});