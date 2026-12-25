import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabase, getDb } from "@/db/client";
import { masterTransactions } from "@/db/schema";
import { readLiveDatabaseSnapshot } from "@/lib/database-backup";
import {
  migrateFreshDb,
  removeDbArtifacts,
  seedIsolatedDb,
} from "@/test/isolated-db";
import { POST } from "./route";

const testDb = path.join(process.cwd(), "data", "test-restore-api.db");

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

function makeRestoreForm(file: File) {
  const form = new FormData();
  form.set("file", file);
  return new Request("http://localhost/api/data/restore", {
    method: "POST",
    body: form,
  });
}

describe("/api/data/restore", () => {
  it("requires a .db file upload", async () => {
    const res = await POST(
      new Request("http://localhost/api/data/restore", {
        method: "POST",
        body: new FormData(),
      })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Choose a .db file/);
  });

  it("rejects non-.db extension", async () => {
    const file = new File([Buffer.from("x")], "notes.txt", {
      type: "application/octet-stream",
    });
    const res = await POST(makeRestoreForm(file));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/SQLite database/);
  });

  it("rejects invalid sqlite without replacing live db", async () => {
    const beforeCount = getDb().select().from(masterTransactions).all().length;
    const wrong = path.join(os.tmpdir(), `restore-wrong-${Date.now()}.db`);
    const foreign = new Database(wrong);
    foreign.exec("CREATE TABLE unrelated (id INTEGER PRIMARY KEY)");
    foreign.close();
    try {
      const bytes = fs.readFileSync(wrong);
      const file = new File([bytes], "wrong.db", {
        type: "application/octet-stream",
      });
      const res = await POST(makeRestoreForm(file));
      expect(res.status).toBe(400);
      expect(getDb().select().from(masterTransactions).all()).toHaveLength(
        beforeCount
      );
    } finally {
      fs.unlinkSync(wrong);
    }
  });

  it("restores a valid budget database snapshot", async () => {
    getDb()
      .insert(masterTransactions)
      .values({
        id: "restore-marker",
        date: "2025-01-15",
        account: "Checking",
        merchantRaw: "Marker",
        descriptionRaw: "Marker",
        amountUsdCents: -100,
        source: "test",
        sourceId: "marker-1",
        importedAt: new Date().toISOString(),
      })
      .run();
    closeDatabase();
    const snapshot = await readLiveDatabaseSnapshot();
    migrateFreshDb(testDb);

    const file = new File([snapshot], "donor.db", {
      type: "application/octet-stream",
    });
    const res = await POST(makeRestoreForm(file));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);

    const restored = getDb()
      .select()
      .from(masterTransactions)
      .where(eq(masterTransactions.id, "restore-marker"))
      .all();
    expect(restored).toHaveLength(1);
  });
});