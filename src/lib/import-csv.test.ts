import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  commitImport,
  mapRows,
  normalizeBankDate,
  previewImport,
  validateColumnMapping,
  type ColumnMapping,
} from "./import-csv";

const testDb = path.join(process.cwd(), "data", "test-import-csv.db");

const mapping: ColumnMapping = {
  date: "Date",
  account: "Account",
  merchant: "Merchant",
  description: "Description",
  amount: "Amount",
};

beforeAll(() => {
  process.env.DATABASE_URL = testDb;
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  execSync("npx tsx src/db/migrate.ts", { env: { ...process.env } });
});

afterAll(() => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
});

describe("normalizeBankDate", () => {
  it("passes through ISO dates", () => {
    expect(normalizeBankDate("2025-12-01")).toBe("2025-12-01");
  });

  it("normalizes slash dates", () => {
    expect(normalizeBankDate("12/5/2025")).toBe("2025-12-05");
    expect(normalizeBankDate("1/9/2024")).toBe("2024-01-09");
  });

  it("normalizes dashed US dates", () => {
    expect(normalizeBankDate("3-14-2025")).toBe("2025-03-14");
  });

  it("rejects unknown formats", () => {
    expect(() => normalizeBankDate("Dec 1 2025")).toThrow(/Invalid date/);
  });
});

describe("validateColumnMapping", () => {
  it("requires mapping fields before reading rows", () => {
    expect(() =>
      validateColumnMapping([], {
        date: "",
        account: "Account",
        merchant: "Merchant",
        description: "Description",
        amount: "Amount",
      })
    ).toThrow(/missing required field: date/);
  });

  it("checks CSV headers when rows exist", () => {
    expect(() =>
      validateColumnMapping(
        [{ Date: "2025-01-01", Account: "x", Merchant: "m", Amount: "1" }],
        {
          ...mapping,
          merchant: "MissingColumn",
        }
      )
    ).toThrow(/missing mapped column "MissingColumn"/);
  });
});

describe("import duplicates and commit", () => {
  const duplicateCsvRows = [
    {
      Date: "12/01/2025",
      Account: "Chase",
      Merchant: "COFFEE SHOP",
      Description: "Latte",
      Amount: "-5.00",
    },
    {
      Date: "12/01/2025",
      Account: "Chase",
      Merchant: "COFFEE SHOP",
      Description: "Latte again",
      Amount: "-5.00",
    },
  ];

  it("assigns distinct ids to identical same-day rows without Transaction ID", () => {
    const mapped = mapRows(duplicateCsvRows, mapping, "csv_upload");
    expect(mapped).toHaveLength(2);
    expect(mapped[0].id).not.toBe(mapped[1].id);
    expect(mapped[0].date).toBe("2025-12-01");
    expect(mapped[1].date).toBe("2025-12-01");
  });

  it("surfaces same-file duplicates in preview", () => {
    const mapped = mapRows(duplicateCsvRows, mapping, "csv_upload");
    const preview = previewImport(mapped);
    expect(preview.sameFileDuplicateCount).toBe(2);
    expect(preview.sameFileDuplicateGroups).toHaveLength(1);
    expect(preview.sameFileDuplicateGroups[0].ids).toHaveLength(2);
    expect(preview.newCount).toBe(2);
  });

  it("inserts both identical rows instead of silently skipping", () => {
    const mapped = mapRows(duplicateCsvRows, mapping, "csv_upload");
    const result = commitImport(mapped);
    expect(result.inserted).toBe(2);
    expect(result.skipped).toBe(0);
  });

  it("skips re-import of the same file via onConflictDoNothing", () => {
    const mapped = mapRows(duplicateCsvRows, mapping, "csv_upload");
    const second = commitImport(mapped);
    expect(second.inserted).toBe(0);
    expect(second.skipped).toBe(2);
  });
});