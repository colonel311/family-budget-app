import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@/db/client";
import {
  migrateFreshDb,
  removeDbArtifacts,
  seedIsolatedDb,
} from "@/test/isolated-db";
import { POST } from "./route";

const testDb = path.join(process.cwd(), "data", "test-backup-api.db");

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

describe("/api/data/backup", () => {
  it("POST creates a timestamped backup entry", async () => {
    const res = await POST();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.backup?.filename).toMatch(/^budget-/);
    expect(Array.isArray(body.backups)).toBe(true);
    expect(body.backups.some((b: { filename: string }) => b.filename === body.backup.filename)).toBe(
      true
    );
  });
});