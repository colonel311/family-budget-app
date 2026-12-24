import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./sha256";
import { deterministicId } from "./import-csv-parse";

describe("sha256Hex", () => {
  it("matches Node crypto for transaction id inputs", () => {
    const samples = [
      "seed:seed-1",
      "csv_upload:abc",
      "2025-12-01|Chase Checking|ACME|485000|1",
      "",
      "a".repeat(1000),
    ];
    for (const sample of samples) {
      expect(sha256Hex(sample)).toBe(
        createHash("sha256").update(sample).digest("hex")
      );
    }
  });

  it("keeps deterministicId stable", () => {
    expect(deterministicId("seed", "seed-1")).toBe(
      createHash("sha256").update("seed:seed-1").digest("hex").slice(0, 32)
    );
  });
});
