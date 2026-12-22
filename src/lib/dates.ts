export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseIsoDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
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