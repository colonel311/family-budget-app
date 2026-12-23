import { getDb } from "@/db/client";
import { classificationDismissals, recurringBills } from "@/db/schema";
import {
  buildCommitmentProposalContext,
  buildMissingRecurringBillProposalKey,
  detectFixedExpenseProposals,
  MISSING_RECURRING_BILL_MERCHANT,
  type FixedExpenseProposal,
} from "@/lib/fixed-expense-proposals";
import { getEffectiveLedger } from "@/lib/ledger";

export function listDismissedProposalKeys(): Set<string> {
  const rows = getDb().select().from(classificationDismissals).all();
  return new Set(rows.map((r) => r.proposalKey));
}

export function getFixedExpenseProposals(
  minConfidence = 0
): FixedExpenseProposal[] {
  const dismissed = listDismissedProposalKeys();
  const lines = getEffectiveLedger();
  const context = buildCommitmentProposalContext();
  return detectFixedExpenseProposals(lines, { minConfidence, context }).filter(
    (p) => !dismissed.has(p.proposalKey)
  );
}

/**
 * Accept adds a `recurring_bills` row for committed buckets missing linkage.
 * Discretionary reclassification from merchant cadence is not offered.
 */
export function acceptFixedExpenseProposal(proposalKey: string): {
  ok: boolean;
  action: "recurring_bill" | "none";
} {
  const proposals = getFixedExpenseProposals(0);
  const proposal = proposals.find((p) => p.proposalKey === proposalKey);
  if (!proposal) {
    return { ok: false, action: "none" };
  }

  if (proposal.kind !== "missing_recurring_bill") {
    return { ok: false, action: "none" };
  }

  const db = getDb();
  const day =
    proposal.typicalDayOfMonth && proposal.typicalDayOfMonth >= 1 && proposal.typicalDayOfMonth <= 28
      ? proposal.typicalDayOfMonth
      : 15;
  const name =
    proposal.merchant && proposal.merchant !== proposal.bucket
      ? `${proposal.bucket} (${proposal.merchant})`
      : proposal.bucket;

  db.insert(recurringBills)
    .values({
      name,
      bucket: proposal.bucket,
      expectedAmountCents: proposal.typicalAmountCents,
      expectedDayOfMonth: day,
    })
  .run();

  return { ok: true, action: "recurring_bill" };
}

export function dismissFixedExpenseProposal(proposalKey: string): void {
  const now = new Date().toISOString();
  getDb()
    .insert(classificationDismissals)
    .values({ proposalKey, dismissedAt: now })
    .onConflictDoUpdate({
      target: classificationDismissals.proposalKey,
      set: { dismissedAt: now },
    })
    .run();
}

export { buildMissingRecurringBillProposalKey, MISSING_RECURRING_BILL_MERCHANT };