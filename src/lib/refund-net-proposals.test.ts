import { describe, expect, it } from "vitest";
import {
  buildRefundNetContext,
  buildRefundNetProposalKey,
  detectRefundNetProposals,
  merchantSimilarity,
  scoreRefundPurchasePair,
} from "@/lib/refund-net-proposals-compute";
import type { EffectiveLine } from "@/lib/ledger-compute";

function line(
  partial: Partial<EffectiveLine> & Pick<EffectiveLine, "masterId" | "kind" | "amountUsdCents" | "bucket">
): EffectiveLine {
  return {
    splitId: null,
    date: "2025-06-10",
    account: "Chase Sapphire",
    merchantRaw: "MERCHANT",
    descriptionRaw: "",
    merchantDisplay: "MERCHANT",
    oneOff: false,
    excluded: false,
    notes: null,
    hasOverride: false,
    hasSplits: false,
    source: "manual",
    sourceId: partial.masterId,
    spendClass: "variable",
    ...partial,
  };
}

describe("refund net suggestion ranking", () => {
  it("prefers exact amount and merchant matches", () => {
    const refund = line({
      masterId: "r1",
      kind: "refund_offset",
      amountUsdCents: 4200,
      bucket: "Refunds",
      date: "2025-06-15",
      merchantDisplay: "TARGET STORE 1234",
    });
    const closePurchase = line({
      masterId: "p1",
      kind: "expense",
      amountUsdCents: -4200,
      bucket: "Household",
      date: "2025-06-01",
      merchantDisplay: "TARGET STORE 1234",
    });
    const farPurchase = line({
      masterId: "p2",
      kind: "expense",
      amountUsdCents: -5000,
      bucket: "Household",
      date: "2025-06-01",
      merchantDisplay: "WALMART",
    });

    const exact = scoreRefundPurchasePair(refund, closePurchase)!;
    const weak = scoreRefundPurchasePair(refund, farPurchase);
    expect(weak).toBeNull();
    expect(exact.confidence).toBeGreaterThan(0.85);

    const proposals = detectRefundNetProposals({
      lines: [refund, closePurchase, farPurchase],
      linkedRefundIds: new Set(),
      linkedPurchaseIds: new Set(),
      dismissedKeys: new Set(),
      minConfidence: 0.55,
    });
    expect(proposals).toHaveLength(1);
    expect(proposals[0].purchaseMasterId).toBe("p1");
    expect(proposals[0].proposalKey).toBe(
      buildRefundNetProposalKey("r1", "p1")
    );
  });

  it("ranks closer purchase dates ahead of stale ones", () => {
    const refund = line({
      masterId: "r1",
      kind: "refund_offset",
      amountUsdCents: 2500,
      bucket: "Refunds",
      date: "2025-06-20",
      merchantDisplay: "AMAZON MARKETPLACE",
    });
    const recent = line({
      masterId: "p-recent",
      kind: "expense",
      amountUsdCents: -2500,
      bucket: "Groceries",
      date: "2025-06-18",
      merchantDisplay: "AMAZON MARKETPLACE",
    });
    const old = line({
      masterId: "p-old",
      kind: "expense",
      amountUsdCents: -2500,
      bucket: "Groceries",
      date: "2025-04-01",
      merchantDisplay: "AMAZON MARKETPLACE",
    });

    const recentScore = scoreRefundPurchasePair(refund, recent)!.confidence;
    const oldScore = scoreRefundPurchasePair(refund, old)!.confidence;
    expect(recentScore).toBeGreaterThan(oldScore);

    const proposals = detectRefundNetProposals({
      lines: [refund, recent, old],
      linkedRefundIds: new Set(),
      linkedPurchaseIds: new Set(),
      dismissedKeys: new Set(),
      minConfidence: 0.55,
    });
    expect(proposals[0].purchaseMasterId).toBe("p-recent");
  });

  it("merchantSimilarity treats shared tokens as partial match", () => {
    expect(
      merchantSimilarity("COSTCO WHOLESALE #123", "COSTCO WHOLESALE")
    ).toBeGreaterThan(0.85);
  });
});

describe("refund net bucket math", () => {
  it("nets confirmed refund credit against purchase bucket spend", () => {
    const purchase = line({
      masterId: "p1",
      kind: "expense",
      amountUsdCents: -8000,
      bucket: "Groceries",
      spendClass: "variable",
    });
    const refund = line({
      masterId: "r1",
      kind: "refund_offset",
      amountUsdCents: 8000,
      bucket: "Refunds",
      date: "2025-06-12",
    });
    const ctx = buildRefundNetContext([purchase, refund], [
      { refundMasterId: "r1", purchaseMasterId: "p1" },
    ]);
    expect(ctx.creditsByBucket.get("Groceries")).toBe(8000);
    expect(ctx.creditsBySpendClass.get("variable")).toBe(8000);
    expect(ctx.linkedRefundMasterIds.has("r1")).toBe(true);
  });
});