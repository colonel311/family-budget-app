import { describe, expect, it } from "vitest";
import { paginateLedgerLines } from "./transactions-list-shared";
import {
  parseTransactionsListQuery,
  resolveTransactionsDateScope,
} from "./transactions-list";
import type { EffectiveLine } from "./ledger-compute";

function line(partial: Partial<EffectiveLine> & { masterId: string; date: string }): EffectiveLine {
  return {
    splitId: null,
    account: "Checking",
    merchantRaw: "x",
    descriptionRaw: "x",
    merchantDisplay: "x",
    amountUsdCents: -100,
    bucket: "Groceries",
    kind: "expense",
    oneOff: false,
    excluded: false,
    notes: null,
    hasOverride: false,
    hasSplits: false,
    source: "import",
    sourceId: "1",
    spendClass: "variable",
    ...partial,
  };
}

const REF = { year: 2025, month: 6, asOf: "2025-06-30" };

describe("resolveTransactionsDateScope", () => {
  it("uses explicit start/end when both provided", () => {
    const scope = resolveTransactionsDateScope(
      {
        startDate: "2025-03-10",
        endDate: "2025-03-20",
        year: null,
        month: null,
      },
      REF
    );
    expect("error" in scope).toBe(false);
    if ("error" in scope) return;
    expect(scope.startDate).toBe("2025-03-10");
    expect(scope.endDate).toBe("2025-03-20");
  });

  it("builds MTD window from year and month", () => {
    const scope = resolveTransactionsDateScope(
      {
        startDate: null,
        endDate: null,
        year: "2025",
        month: "6",
        asOf: "2025-12-24",
      },
      REF
    );
    expect("error" in scope).toBe(false);
    if ("error" in scope) return;
    expect(scope.startDate).toBe("2025-06-01");
    expect(scope.endDate).toBe("2025-06-30");
  });
});

describe("paginateLedgerLines", () => {
  it("slices deterministically after caller sort", () => {
    const lines = [
      line({ masterId: "a", date: "2025-06-03" }),
      line({ masterId: "b", date: "2025-06-02" }),
      line({ masterId: "c", date: "2025-06-01" }),
    ];
    const page = paginateLedgerLines(lines, 1, 1);
    expect(page.total).toBe(3);
    expect(page.transactions).toHaveLength(1);
    expect(page.transactions[0].masterId).toBe("b");
    expect(page.hasMore).toBe(true);
  });
});

describe("parseTransactionsListQuery", () => {
  it("maps search params to ledger filters", () => {
    const parsed = parseTransactionsListQuery(
      new URLSearchParams(
        "year=2025&month=6&account=Checking&kind=income&search=bonus&offset=10&limit=25&asOf=2025-06-15"
      ),
      REF
    );
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.filters.account).toBe("Checking");
    expect(parsed.filters.kind).toBe("income");
    expect(parsed.offset).toBe(10);
    expect(parsed.limit).toBe(25);
    expect(parsed.scope.endDate).toBe("2025-06-15");
  });
});