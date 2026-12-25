import type { AccountType } from "./schema";

/** Former hardcoded defaults — used for idempotent backfill on upgrade and seed. */
export const LEGACY_DEFAULT_ACCOUNTS: ReadonlyArray<{
  name: string;
  type: AccountType;
}> = [
  { name: "Chase Checking", type: "checking" },
  { name: "Chase Sapphire", type: "card" },
  { name: "Ally Savings", type: "savings" },
];