import { todayIsoDate } from "@/lib/dates";

export function maxDateFromRows(dates: string[]): string | null {
  if (dates.length === 0) return null;
  return dates.reduce((max, date) => (date > max ? date : max));
}

/** Use today when the current month has data; otherwise fall back to latest seeded/imported date. */
export function referenceAsOfDateFromMax(max: string | null): string {
  const today = todayIsoDate();
  if (!max) return today;
  const [ty, tm] = today.split("-").map(Number);
  const [my, mm] = max.split("-").map(Number);
  if (ty * 12 + tm <= my * 12 + mm) {
    return today > max ? max : today;
  }
  return max;
}
