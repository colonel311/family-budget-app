import { describe, expect, it } from "vitest";
import {
  buildMtdSearchParams,
  canAdvanceMtdMonth,
  formatYearMonthLabel,
  isReferenceMtdMonth,
  parseMtdMonthFromSearch,
  shiftMtdMonth,
} from "./mtd-navigation";

describe("mtd navigation helpers", () => {
  it("parses valid year/month query params", () => {
    expect(parseMtdMonthFromSearch("2025", "6")).toEqual({
      year: 2025,
      month: 6,
    });
    expect(parseMtdMonthFromSearch(null, null)).toBeNull();
  });

  it("rejects partial or invalid month params", () => {
    expect(parseMtdMonthFromSearch("2025", null)).toBeNull();
    expect(parseMtdMonthFromSearch(null, "6")).toBeNull();
    expect(parseMtdMonthFromSearch("2025", "0")).toBeNull();
    expect(parseMtdMonthFromSearch("2025", "13")).toBeNull();
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMtdMonth(2025, 1, -1)).toEqual({ year: 2024, month: 12 });
    expect(shiftMtdMonth(2025, 12, 1)).toEqual({ year: 2026, month: 1 });
  });

  it("blocks advancing past the reference month", () => {
    const anchor = { year: 2025, month: 6 };
    expect(canAdvanceMtdMonth({ year: 2025, month: 5 }, anchor)).toBe(true);
    expect(canAdvanceMtdMonth({ year: 2025, month: 6 }, anchor)).toBe(false);
    expect(isReferenceMtdMonth({ year: 2025, month: 6 }, anchor)).toBe(true);
  });

  it("builds shareable search params", () => {
    const params = buildMtdSearchParams(2025, 6);
    expect(params.get("year")).toBe("2025");
    expect(params.get("month")).toBe("6");
  });

  it("formats month labels for the switcher", () => {
    expect(formatYearMonthLabel(2025, 6)).toBe("June 2025");
  });
});