import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@/db/client";
import {
  migrateFreshDb,
  removeDbArtifacts,
  seedIsolatedDb,
} from "@/test/isolated-db";
import { GET } from "./route";

const testDb = path.join(process.cwd(), "data", "test-download-api.db");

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

describe("/api/data/download", () => {
  it("returns octet-stream for current database", async () => {
    const res = await GET(
      new Request("http://localhost/api/data/download?file=current")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/octet-stream");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.length).toBeGreaterThan(0);
  });

  it("rejects path traversal in backup filename", async () => {
    const res = await GET(
      new Request(
        "http://localhost/api/data/download?file=../../../etc/passwd"
      )
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid backup name/);
  });

  it("returns 404 for missing named backup", async () => {
    const res = await GET(
      new Request(
        "http://localhost/api/data/download?file=budget-2099-01-01T00-00-00.db"
      )
    );
    expect(res.status).toBe(404);
  });
});