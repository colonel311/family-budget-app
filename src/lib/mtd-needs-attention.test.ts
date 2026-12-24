import { describe, expect, it } from "vitest";
import type { EffectiveLine } from "@/lib/ledger";
import {
  buildMtdNeedsAttention,
  detectBillPriceCreep,
  isUncategorizedImport,
} from "./mtd-needs-attention";

function line(partial: Partial<EffectiveLine>): EffectiveLine {
  return {
    masterId: partial.masterId ?? "m1",
    splitId: null,
    date: partial.date ?? "2025-06-10",
    account: "Chase Checking",
    merchantRaw: "TEST",
    descriptionRaw: "",
    merchantDisplay: "Test",
    amountUsdCents: partial.amountUsdCents ?? -1000,
    bucket: partial.bucket ?? "Groceries",
    kind: partial.kind ?? "expense",
    oneOff: partial.oneOff ?? false,
    excluded: partial.excluded ?? false,
    notes: null,
    hasOverride: false,
    hasSplits: false,
    source: partial.source ?? "csv_upload",
    sourceId: "s1",
    spendClass: partial.spendClass ?? "variable",
  };
}

describe("isUncategorizedImport", () => {
  it("counts imported uncategorized expenses only", () => {
    expect(
      isUncategorizedImport(
        line({ bucket: "Uncategorized", kind: "expense", source: "csv_upload" })
      )
    ).toBe(true);
    expect(
      isUncategorizedImport(
        line({ bucket: "Uncategorized", kind: "expense", source: "manual" })
      )
    ).toBe(false);
  });
});

describe("detectBillPriceCreep", () => {
  it("flags payments more than 5% above expected", () => {
    const bill = {
      name: "Internet",
      bucket: "Internet",
      expectedAmountCents: 10_000,
      expectedDayOfMonth: 10,
    };
    const lines = [
      line({
        bucket: "Internet",
        spendClass: "fixed",
        amountUsdCents: -10_600,
      }),
    ];
    expect(detectBillPriceCreep(lines, bill)?.actualCents).toBe(10_600);
  });
});

describe("buildMtdNeedsAttention", () => {
  it("emits uncategorized and creep items with month-scoped links", () => {
    const bill = {
      id: 1,
      name: "Internet",
      bucket: "Internet",
      expectedAmountCents: 10_000,
      expectedDayOfMonth: 10,
    };
    const lines = [
      line({ bucket: "Uncategorized", amountUsdCents: -2500 }),
      line({
        bucket: "Internet",
        spendClass: "fixed",
        amountUsdCents: -10_600,
      }),
    ];
    const items = buildMtdNeedsAttention({
      year: 2025,
      month: 6,
      asOf: "2025-06-20",
      monthStart: "2025-06-01",
      ledgerEndDate: "2025-06-20",
      lines,
      recurringBills: [bill],
      paidThresholdFraction: 0.9,
    });
    expect(items.some((i) => i.kind === "uncategorized_import")).toBe(true);
    expect(items.some((i) => i.kind === "bill_price_creep")).toBe(true);
    expect(items[0].href).toContain("startDate=2025-06-01");
    expect(items[0].href).toContain("uncategorizedOnly=1");
  });
});