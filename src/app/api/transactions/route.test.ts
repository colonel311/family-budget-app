import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testDb = path.join(process.cwd(), "data", "test-transactions-list-api.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
  execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });
});

afterAll(() => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
});

describe("/api/transactions", () => {
  it("defaults to reference-month MTD window and paginates", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/transactions?limit=5"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.scope.startDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(body.scope.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.limit).toBe(5);
    expect(body.transactions.length).toBeLessThanOrEqual(5);
    expect(body.total).toBeGreaterThan(0);
    expect(body.order).toContain("date descending");
  });

  it("honors year/month scope and kind filter", async () => {
    const { GET } = await import("./route");
    const res = await GET(
      new Request(
        "http://localhost/api/transactions?year=2025&month=6&kind=expense&limit=200"
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.scope.startDate).toBe("2025-06-01");
    expect(body.scope.endDate).toBe("2025-06-30");
    for (const row of body.transactions) {
      expect(row.kind).toBe("expense");
      expect(row.date >= "2025-06-01" && row.date <= "2025-06-30").toBe(true);
    }
  });

  it("rejects mismatched date pair", async () => {
    const { GET } = await import("./route");
    const res = await GET(
      new Request("http://localhost/api/transactions?startDate=2025-06-01")
    );
    expect(res.status).toBe(400);
  });
});