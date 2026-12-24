import { addCalendarMonths, compareYearMonth } from "@/lib/dates";

export const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export type YearMonth = { year: number; month: number };

export function formatYearMonthLabel(year: number, month: number): string {
  const name = MONTH_LABELS[month - 1];
  return name ? `${name} ${year}` : `${year}-${month}`;
}

export function parseMtdMonthFromSearch(
  yearParam: string | null,
  monthParam: string | null
): YearMonth | null {
  if (yearParam == null && monthParam == null) return null;
  if (yearParam == null || monthParam == null) return null;
  const year = Number(yearParam);
  const month = Number(monthParam);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    year < 1970 ||
    year > 2100
  ) {
    return null;
  }
  return { year, month };
}

export function buildMtdSearchParams(year: number, month: number): URLSearchParams {
  const params = new URLSearchParams();
  params.set("year", String(year));
  params.set("month", String(month));
  return params;
}

export function shiftMtdMonth(
  year: number,
  month: number,
  delta: number
): YearMonth {
  return addCalendarMonths(year, month, delta);
}

export function canAdvanceMtdMonth(
  selected: YearMonth,
  navAnchor: YearMonth
): boolean {
  return compareYearMonth(selected, navAnchor) < 0;
}

export function isReferenceMtdMonth(
  selected: YearMonth,
  navAnchor: YearMonth
): boolean {
  return compareYearMonth(selected, navAnchor) === 0;
}