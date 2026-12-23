/**
 * Fixed buckets with monthly ledger charges but no `recurring_bills` row — used by
 * `seed.ts` and tested via `detectFixedExpenseProposals` (demo commitment panel).
 */
export type CommitmentDemoBucket = {
  bucket: string;
  monthlyLimitCents: number;
  /** Substring matched against `merchant_raw` for categorization_rules. */
  rulePattern: string;
  merchant: string;
  description: string;
  amountCents: number;
  dayOfMonth: number;
  account: string;
};

export const seedCommitmentDemoBuckets: readonly CommitmentDemoBucket[] = [
  {
    bucket: "Mortgage",
    monthlyLimitCents: 184500,
    rulePattern: "wells fargo home",
    merchant: "WELLS FARGO HOME MTG",
    description: "Mortgage payment",
    amountCents: -184500,
    dayOfMonth: 1,
    account: "Chase Checking",
  },
  {
    bucket: "Cell Phone",
    monthlyLimitCents: 8999,
    rulePattern: "t-mobile",
    merchant: "T-MOBILE",
    description: "Wireless plan",
    amountCents: -8999,
    dayOfMonth: 6,
    account: "Chase Checking",
  },
  {
    bucket: "Streaming",
    monthlyLimitCents: 2299,
    rulePattern: "netflix",
    merchant: "NETFLIX.COM",
    description: "Streaming subscription",
    amountCents: -2299,
    dayOfMonth: 14,
    account: "Chase Sapphire",
  },
  {
    bucket: "Gym",
    monthlyLimitCents: 2499,
    rulePattern: "planet fitness",
    merchant: "PLANET FITNESS",
    description: "Gym membership",
    amountCents: -2499,
    dayOfMonth: 3,
    account: "Chase Sapphire",
  },
  {
    bucket: "HOA",
    monthlyLimitCents: 32500,
    rulePattern: "sunset hoa",
    merchant: "SUNSET HOA",
    description: "HOA dues",
    amountCents: -32500,
    dayOfMonth: 18,
    account: "Chase Checking",
  },
  {
    bucket: "Life Insurance",
    monthlyLimitCents: 8900,
    rulePattern: "northwestern mut",
    merchant: "NORTHWESTERN MUTUAL",
    description: "Term life premium",
    amountCents: -8900,
    dayOfMonth: 25,
    account: "Chase Checking",
  },
] as const;

/** Build proposal test lines mirroring seed charges for one calendar year. */
export function commitmentDemoProposalLines(
  year: number
): Array<{
  date: string;
  merchantRaw: string;
  bucket: string;
  amountUsdCents: number;
}> {
  const pad = (n: number) => String(n).padStart(2, "0");
  const lines: Array<{
    date: string;
    merchantRaw: string;
    bucket: string;
    amountUsdCents: number;
  }> = [];
  for (const def of seedCommitmentDemoBuckets) {
    for (let m = 1; m <= 12; m++) {
      lines.push({
        date: `${year}-${pad(m)}-${pad(def.dayOfMonth)}`,
        merchantRaw: def.merchant,
        bucket: def.bucket,
        amountUsdCents: def.amountCents,
      });
    }
  }
  return lines;
}