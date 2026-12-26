import { getDb } from "@/db/client";
import { classificationDismissals, refundNetLinks } from "@/db/schema";
import {
  buildRefundNetProposalKey,
  detectRefundNetProposals,
  type RefundNetProposal,
} from "@/lib/refund-net-proposals-compute";
import { getEffectiveLedger } from "@/lib/ledger";
import { loadBudgetTablesFromSqlite } from "@/lib/sqlite-tables";

export function listRefundNetLinks() {
  return getDb().select().from(refundNetLinks).all();
}

export function listDismissedRefundProposalKeys(): Set<string> {
  const rows = getDb().select().from(classificationDismissals).all();
  return new Set(
    rows
      .map((r) => r.proposalKey)
      .filter((k) => k.startsWith("refund_net|"))
  );
}

export function getRefundNetProposals(
  minConfidence = 0.55
): RefundNetProposal[] {
  const tables = loadBudgetTablesFromSqlite();
  const links = tables.refundNetLinks ?? [];
  const linkedRefundIds = new Set(links.map((l) => l.refundMasterId));
  const linkedPurchaseIds = new Set(links.map((l) => l.purchaseMasterId));
  const dismissed = listDismissedRefundProposalKeys();
  const lines = getEffectiveLedger();
  return detectRefundNetProposals({
    lines,
    linkedRefundIds,
    linkedPurchaseIds,
    dismissedKeys: dismissed,
    minConfidence,
  });
}

export function acceptRefundNetProposal(proposalKey: string): {
  ok: boolean;
} {
  const proposals = getRefundNetProposals(0);
  const proposal = proposals.find((p) => p.proposalKey === proposalKey);
  if (!proposal) return { ok: false };

  const now = new Date().toISOString();
  getDb()
    .insert(refundNetLinks)
    .values({
      refundMasterId: proposal.refundMasterId,
      purchaseMasterId: proposal.purchaseMasterId,
      confirmedAt: now,
    })
    .run();
  return { ok: true };
}

export function dismissRefundNetProposal(proposalKey: string): void {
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

export { buildRefundNetProposalKey };