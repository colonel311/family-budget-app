import { describe, expect, it } from "vitest";
import {
  addCalendarMonths,
  compareYearMonth,
  DEFAULT_HOUSEHOLD_TIMEZONE,
  householdTimezone,
  isoDateInTimeZone,
  monthElapsedFraction,
  mtdEffectiveAsOf,
  todayIsoDate,
} from "./dates";

describe("household calendar dates", () => {
  it("defaults to Indiana household timezone", () => {
    const prev = process.env.BUDGET_TIMEZONE;
    delete process.env.BUDGET_TIMEZONE;
    expect(householdTimezone()).toBe(DEFAULT_HOUSEHOLD_TIMEZONE);
    if (prev) process.env.BUDGET_TIMEZONE = prev;
  });

  it("formats calendar day in household timezone, not UTC", () => {
    const instant = new Date("2025-06-16T03:30:00.000Z");
    expect(isoDateInTimeZone(instant, "America/Indiana/Indianapolis")).toBe(
      "2025-06-15"
    );
    expect(isoDateInTimeZone(instant, "UTC")).toBe("2025-06-16");
  });

  it("honors BUDGET_TIMEZONE override via householdTimezone()", () => {
    const prev = process.env.BUDGET_TIMEZONE;
    process.env.BUDGET_TIMEZONE = "Pacific/Kiritimati";
    const utcEvening = new Date("2025-01-01T10:00:00.000Z");
    expect(isoDateInTimeZone(utcEvening, householdTimezone())).toBe("2025-01-02");
    expect(todayIsoDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    if (prev) process.env.BUDGET_TIMEZONE = prev;
    else delete process.env.BUDGET_TIMEZONE;
  });
});

describe("mtdEffectiveAsOf", () => {
  it("clamps as-of to month end for historical months", () => {
    const { ledgerEndDate, paceAsOf } = mtdEffectiveAsOf(2025, 6, "2025-12-24");
    expect(ledgerEndDate).toBe("2025-06-30");
    expect(paceAsOf).toBe("2025-06-30");
  });

  it("keeps partial month for current-month views", () => {
    const { paceAsOf } = mtdEffectiveAsOf(2025, 6, "2025-06-15");
    expect(paceAsOf).toBe("2025-06-15");
  });

  it("drives elapsed fraction inside the selected month", () => {
    const juneStart = "2025-06-01";
    expect(monthElapsedFraction(juneStart, "2025-12-24")).toBe(1);
    expect(monthElapsedFraction(juneStart, "2025-06-15")).toBeCloseTo(0.5, 2);
    const clamped = mtdEffectiveAsOf(2025, 6, "2025-12-24").paceAsOf;
    expect(monthElapsedFraction(juneStart, clamped)).toBe(1);
  });
});

describe("calendar month arithmetic", () => {
  it("adds and compares year-month pairs", () => {
    expect(addCalendarMonths(2025, 12, 1)).toEqual({ year: 2026, month: 1 });
    expect(addCalendarMonths(2025, 1, -1)).toEqual({ year: 2024, month: 12 });
    expect(compareYearMonth({ year: 2025, month: 6 }, { year: 2025, month: 5 })).toBe(
      1
    );
  });
});