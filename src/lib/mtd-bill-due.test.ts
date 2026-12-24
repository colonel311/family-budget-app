import { describe, expect, it } from "vitest";
import {
  billDueGraceEndDate,
  isBillMissedAsOf,
  recurringBillDueStatus,
  weekendAdjustedDueDate,
} from "./mtd-bill-due";

describe("weekendAdjustedDueDate", () => {
  it("moves Saturday due dates to Monday", () => {
    const due = weekendAdjustedDueDate(2025, 3, 1);
    expect(due.getDay()).toBe(1);
    expect(due.getDate()).toBe(3);
  });

  it("moves Sunday due dates to Monday", () => {
    const due = weekendAdjustedDueDate(2025, 2, 2);
    expect(due.getDay()).toBe(1);
    expect(due.getDate()).toBe(3);
  });
});

describe("utility seasonal grace", () => {
  const utilityBill = {
    name: "Electric (Duke)",
    bucket: "Utilities",
    expectedAmountCents: 14_000,
    expectedDayOfMonth: 12,
  };

  it("extends January utility grace by five days after weekend-adjusted due", () => {
    const end = billDueGraceEndDate(2025, 1, utilityBill);
    // Day 12 is Sunday → Monday 13, plus 5 seasonal days → 18.
    expect(end.getDate()).toBe(18);
  });

  it("does not flag utility as missed inside seasonal grace", () => {
    expect(
      isBillMissedAsOf(2025, 1, utilityBill, "2025-01-18", false)
    ).toBe(false);
    expect(
      isBillMissedAsOf(2025, 1, utilityBill, "2025-01-19", false)
    ).toBe(true);
  });
});

describe("recurringBillDueStatus", () => {
  const bill = {
    name: "Internet",
    bucket: "Internet",
    expectedAmountCents: 1000,
    expectedDayOfMonth: 10,
  };

  it("marks paid when threshold met", () => {
    expect(
      recurringBillDueStatus(2025, 6, bill, "2025-06-15", 950, 0.9)
    ).toBe("paid");
  });

  it("stays pending before grace end", () => {
    expect(
      recurringBillDueStatus(2025, 6, bill, "2025-06-10", 0, 0.9)
    ).toBe("pending");
  });
});