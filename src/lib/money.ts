export function formatUsd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const remainder = abs % 100;
  return `${sign}$${dollars.toLocaleString("en-US")}.${remainder.toString().padStart(2, "0")}`;
}

export function parseUsdToCents(value: string): number {
  const cleaned = value.replace(/[$,\s]/g, "");
  const negative = cleaned.startsWith("-");
  const num = Number(negative ? cleaned.slice(1) : cleaned);
  if (Number.isNaN(num)) throw new Error(`Invalid amount: ${value}`);
  const cents = Math.round(num * 100);
  return negative ? -cents : cents;
}

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}