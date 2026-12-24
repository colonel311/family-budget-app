/** Household calendar timezone (avoid UTC midnight rolling the date early ET). */
export const DEFAULT_HOUSEHOLD_TIMEZONE = "America/Indiana/Indianapolis";

export function householdTimezone(): string {
  const fromEnv = process.env.BUDGET_TIMEZONE?.trim();
  return fromEnv || DEFAULT_HOUSEHOLD_TIMEZONE;
}

/** ISO calendar date (YYYY-MM-DD) for an instant in the given IANA timezone. */
export function isoDateInTimeZone(
  date: Date,
  timeZone: string = householdTimezone()
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function todayIsoDate(timeZone?: string): string {
  return isoDateInTimeZone(new Date(), timeZone ?? householdTimezone());
}

export function parseIsoDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function monthBounds(
  year: number,
  month: number
): { start: string; end: string } {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const dim = daysInMonth(year, month);
  const end = `${year}-${String(month).padStart(2, "0")}-${String(dim).padStart(2, "0")}`;
  return { start, end };
}

/**
 * Clamp an as-of date to the selected month so MTD pace, bill due status, and
 * ledger windows are judged inside that month — not against today's calendar day.
 */
export function mtdEffectiveAsOf(
  year: number,
  month: number,
  asOf: string
): { ledgerEndDate: string; paceAsOf: string } {
  const { end: monthEnd } = monthBounds(year, month);
  const ledgerEndDate = asOf < monthEnd ? asOf : monthEnd;
  return { ledgerEndDate, paceAsOf: ledgerEndDate };
}

export function monthElapsedFraction(
  refDate: string,
  asOf: string = todayIsoDate()
): number {
  const ref = parseIsoDate(refDate);
  const as = parseIsoDate(asOf);
  if (
    ref.getFullYear() !== as.getFullYear() ||
    ref.getMonth() !== as.getMonth()
  ) {
    if (as < ref) return 0;
    return 1;
  }
  const dim = daysInMonth(ref.getFullYear(), ref.getMonth() + 1);
  const day = as.getDate();
  return Math.min(1, Math.max(0, day / dim));
}

export function inMonth(date: string, year: number, month: number): boolean {
  const [y, m] = date.split("-").map(Number);
  return y === year && m === month;
}

export function inYear(date: string, year: number): boolean {
  return Number(date.slice(0, 4)) === year;
}

export function yearMonthKey(year: number, month: number): string {
  return `${year}-${month.toString().padStart(2, "0")}`;
}

export function compareYearMonth(
  a: { year: number; month: number },
  b: { year: number; month: number }
): number {
  if (a.year !== b.year) return a.year - b.year;
  return a.month - b.month;
}

/** Move by calendar months (month is 1–12). */
export function addCalendarMonths(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}