import { getDb } from "@/db/client";
import { recurringBills } from "@/db/schema";
import { buildBucketSpendClassContext } from "@/lib/spend-class";
import {
  detectFixedExpenseProposals as detectFixedExpenseProposalsWithContext,
  type CommitmentProposalContext,
  type FixedExpenseProposal,
  type ProposalLineInput,
} from "@/lib/fixed-expense-proposals-compute";

export {
  AMOUNT_TOLERANCE_CENTS,
  AMOUNT_TOLERANCE_RATIO,
  MIN_DISTINCT_MONTHS,
  GAP_DAYS_MIN,
  GAP_DAYS_MAX,
  DAY_OF_MONTH_SPREAD_MAX,
  MISSING_RECURRING_BILL_MERCHANT,
  buildProposalKey,
  buildMissingRecurringBillProposalKey,
  amountsWithinTolerance,
  evaluateMonthlyCadence,
  type CommitmentProposalKind,
  type FixedExpenseProposal,
  type ProposalLineInput,
  type CommitmentProposalContext,
} from "@/lib/fixed-expense-proposals-compute";

export function detectFixedExpenseProposals(
  lines: ProposalLineInput[],
  opts: {
    minConfidence?: number;
    context?: CommitmentProposalContext;
  } = {}
): FixedExpenseProposal[] {
  return detectFixedExpenseProposalsWithContext(lines, {
    ...opts,
    context: opts.context ?? buildCommitmentProposalContext(),
  });
}

export function buildCommitmentProposalContext(): CommitmentProposalContext {
  const rows = getDb()
    .select({ bucket: recurringBills.bucket })
    .from(recurringBills)
    .all();
  return {
    bucketCtx: buildBucketSpendClassContext(),
    recurringBillBuckets: new Set(rows.map((r) => r.bucket)),
  };
}
