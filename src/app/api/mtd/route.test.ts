import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET } from "./route";
import { referenceYearMonth } from "@/lib/reference-date";

const testDb = path.join(process.cwd(), "data", "test-mtd-api.db");

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
  execSync("npx tsx src/db/seed.ts", { env: { ...process.env } });
});

afterAll(() => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
});

describe("/api/mtd", () => {
  it("returns navAnchor and clamps historical months via mtd math", async () => {
    const res = await GET(
      new Request("http://localhost/api/mtd?year=2025&month=5&asOf=2025-12-24")
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.year).toBe(2025);
    expect(body.month).toBe(5);
    expect(body.asOf).toBe("2025-05-31");
    const ref = referenceYearMonth();
    expect(body.navAnchor).toEqual({ year: ref.year, month: ref.month });
  });

  it("rejects invalid month query params", async () => {
    const res = await GET(
      new Request("http://localhost/api/mtd?year=2025&month=13")
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid/);
  });
});