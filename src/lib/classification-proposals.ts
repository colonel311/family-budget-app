import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { categoryLimits, classificationDismissals } from "@/db/schema";
import {
  detectFixedExpenseProposals,
  type FixedExpenseProposal,
} from "@/lib/fixed-expense-proposals";
import { getEffectiveLedger } from "@/lib/ledger";
import { upsertOverride } from "@/lib/overrides";

export function listDismissedProposalKeys(): Set<string> {
  const rows = getDb().select().from(classificationDismissals).all();
  return new Set(rows.map((r) => r.proposalKey));
}

export function getFixedExpenseProposals(
  minConfidence = 0
): FixedExpenseProposal[] {
  const dismissed = listDismissedProposalKeys();
  const lines = getEffectiveLedger();
  return detectFixedExpenseProposals(lines, { minConfidence }).filter(
    (p) => !dismissed.has(p.proposalKey)
  );
}

function merchantMatches(lineMerchant: string, proposalMerchant: string): boolean {
  return (
    lineMerchant.trim().toLowerCase() === proposalMerchant.trim().toLowerCase()
  );
}

/**
 * Accept path (smallest coherent change):
 * - If the bucket has a `category_limits` row and ≥90% of bucket expense lines
 *   share this merchant → set `spend_class = 'fixed'` on the bucket.
 * - Otherwise → set `transaction_overrides.spend_class = 'fixed'` on matching
 *   master transactions (merchant + bucket), for shared buckets like Groceries.
 *
 * We do not auto-insert `recurring_bills` here; that stays a manual Settings edit
 * so expected due-day amounts remain explicit user input.
 */
export function acceptFixedExpenseProposal(proposalKey: string): {
  ok: boolean;
  action: "bucket_limit" | "transaction_overrides";
} {
  const proposals = getFixedExpenseProposals(0);
  const proposal = proposals.find((p) => p.proposalKey === proposalKey);
  if (!proposal) {
    return { ok: false, action: "transaction_overrides" };
  }

  const lines = getEffectiveLedger().filter(
    (l) =>
      l.bucket === proposal.bucket &&
      l.kind === "expense" &&
      l.amountUsdCents < 0 &&
      !l.excluded &&
      !l.oneOff
  );
  const matching = lines.filter((l) =>
    merchantMatches(l.merchantDisplay || l.merchantRaw, proposal.merchant)
  );
  const share =
    lines.length > 0 ? matching.length / lines.length : 0;

  const db = getDb();
  const limitRow = db
    .select()
    .from(categoryLimits)
    .where(eq(categoryLimits.bucket, proposal.bucket))
    .get();

  if (limitRow && share >= 0.9) {
    db.update(categoryLimits)
      .set({ spendClass: "fixed" })
      .where(eq(categoryLimits.bucket, proposal.bucket))
      .run();
    return { ok: true, action: "bucket_limit" };
  }

  const masterIds = new Set(matching.map((l) => l.masterId));
  for (const masterId of masterIds) {
    const line = matching.find((l) => l.masterId === masterId)!;
    upsertOverride({
      masterTransactionId: masterId,
      bucket: line.bucket,
      kind: line.kind,
      spendClass: "fixed",
    });
  }
  return { ok: true, action: "transaction_overrides" };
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