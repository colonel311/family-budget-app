import type { SpendClass } from "@/db/schema";
import { isHouseholdExpenseBucket } from "@/lib/category-limits-compute";
import type { EffectiveLine } from "@/lib/ledger-compute";

export const REFUND_NET_PROPOSAL_PREFIX = "refund_net";

export const REFUND_MAX_DAYS_AFTER_PURCHASE = 120;
export const REFUND_AMOUNT_RATIO_MIN = 0.85;
export const REFUND_AMOUNT_TOLERANCE_CENTS = 100;

export type RefundNetProposal = {
  proposalKey: string;
  refundMasterId: string;
  purchaseMasterId: string;
  refundDate: string;
  purchaseDate: string;
  refundMerchant: string;
  purchaseMerchant: string;
  purchaseBucket: string;
  refundAmountCents: number;
  purchaseAmountCents: number;
  confidence: number;
  reasons: string[];
};

export type RefundNetLinkInput = {
  refundMasterId: string;
  purchaseMasterId: string;
};

export function buildRefundNetProposalKey(
  refundMasterId: string,
  purchaseMasterId: string
): string {
  return `${REFUND_NET_PROPOSAL_PREFIX}|${refundMasterId}|${purchaseMasterId}`;
}

function normalizeMerchant(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function merchantSimilarity(a: string, b: string): number {
  const na = normalizeMerchant(a);
  const nb = normalizeMerchant(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.88;
  const ta = na.split(/\s+/).filter((t) => t.length > 2);
  const tb = new Set(nb.split(/\s+/).filter((t) => t.length > 2));
  if (!ta.length || !tb.size) return 0;
  let inter = 0;
  for (const token of ta) {
    if (tb.has(token)) inter += 1;
  }
  return inter / Math.max(ta.length, tb.size);
}

function daysBetween(earlier: string, later: string): number {
  const a = Date.parse(`${earlier}T12:00:00Z`);
  const b = Date.parse(`${later}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 9999;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export type RefundMatchScore = {
  confidence: number;
  reasons: string[];
  amountRatio: number;
  merchantScore: number;
  daysAfterPurchase: number;
};

export function scoreRefundPurchasePair(
  refund: Pick<
    EffectiveLine,
    "date" | "merchantDisplay" | "merchantRaw" | "amountUsdCents" | "kind"
  >,
  purchase: Pick<
    EffectiveLine,
    | "date"
    | "merchantDisplay"
    | "merchantRaw"
    | "amountUsdCents"
    | "kind"
    | "bucket"
    | "excluded"
  >
): RefundMatchScore | null {
  if (refund.kind !== "refund_offset" || refund.amountUsdCents <= 0) {
    return null;
  }
  if (
    purchase.kind !== "expense" ||
    purchase.amountUsdCents >= 0 ||
    purchase.excluded ||
    !isHouseholdExpenseBucket(purchase.bucket)
  ) {
    return null;
  }
  if (purchase.date > refund.date) return null;

  const refundAbs = refund.amountUsdCents;
  const purchaseAbs = Math.abs(purchase.amountUsdCents);
  const amountRatio =
    Math.min(refundAbs, purchaseAbs) / Math.max(refundAbs, purchaseAbs);
  const amountDelta = Math.abs(refundAbs - purchaseAbs);
  if (
    amountRatio < REFUND_AMOUNT_RATIO_MIN &&
    amountDelta > REFUND_AMOUNT_TOLERANCE_CENTS
  ) {
    return null;
  }

  const merchantScore = merchantSimilarity(
    refund.merchantDisplay || refund.merchantRaw,
    purchase.merchantDisplay || purchase.merchantRaw
  );
  const daysAfterPurchase = daysBetween(purchase.date, refund.date);
  if (daysAfterPurchase > REFUND_MAX_DAYS_AFTER_PURCHASE) return null;

  const dateScore =
    daysAfterPurchase <= 7
      ? 1
      : daysAfterPurchase <= 30
        ? 0.85
        : daysAfterPurchase <= 60
          ? 0.7
          : 0.55;

  const amountScore =
    amountRatio >= 0.99
      ? 1
      : amountRatio >= 0.95
        ? 0.9
        : amountRatio >= REFUND_AMOUNT_RATIO_MIN
          ? 0.75
          : 0.6;

  const merchantWeight = merchantScore >= 0.5 ? merchantScore : merchantScore * 0.5;
  const confidence =
    amountScore * 0.45 + merchantWeight * 0.35 + dateScore * 0.2;

  const reasons: string[] = [];
  if (amountRatio >= 0.99) reasons.push("Amount matches the purchase");
  else if (amountRatio >= REFUND_AMOUNT_RATIO_MIN) {
    reasons.push("Amount is close to the purchase");
  } else {
    reasons.push("Amount is within tolerance of the purchase");
  }
  if (merchantScore >= 0.85) reasons.push("Merchant names align");
  else if (merchantScore >= 0.5) reasons.push("Merchant names partially match");
  if (daysAfterPurchase <= 14) reasons.push("Refund posted within two weeks");
  else if (daysAfterPurchase <= 45) reasons.push("Refund posted within ~6 weeks");
  reasons.push(`Purchase bucket: ${purchase.bucket}`);

  return {
    confidence,
    reasons,
    amountRatio,
    merchantScore,
    daysAfterPurchase,
  };
}

export type DetectRefundNetProposalsInput = {
  lines: EffectiveLine[];
  linkedRefundIds: ReadonlySet<string>;
  linkedPurchaseIds: ReadonlySet<string>;
  dismissedKeys: ReadonlySet<string>;
  minConfidence?: number;
};

export function detectRefundNetProposals(
  input: DetectRefundNetProposalsInput
): RefundNetProposal[] {
  const minConfidence = input.minConfidence ?? 0.55;
  const refunds = input.lines.filter(
    (l) =>
      l.kind === "refund_offset" &&
      l.amountUsdCents > 0 &&
      !l.excluded &&
      !input.linkedRefundIds.has(l.masterId)
  );
  const purchases = input.lines.filter(
    (l) =>
      l.kind === "expense" &&
      l.amountUsdCents < 0 &&
      !l.excluded &&
      isHouseholdExpenseBucket(l.bucket) &&
      !input.linkedPurchaseIds.has(l.masterId)
  );

  const proposals: RefundNetProposal[] = [];

  for (const refund of refunds) {
    let best: RefundNetProposal | null = null;
    let bestScore = 0;

    for (const purchase of purchases) {
      const scored = scoreRefundPurchasePair(refund, purchase);
      if (!scored || scored.confidence < minConfidence) continue;
      if (scored.merchantScore < 0.35 && scored.amountRatio < 0.95) continue;

      const proposalKey = buildRefundNetProposalKey(
        refund.masterId,
        purchase.masterId
      );
      if (input.dismissedKeys.has(proposalKey)) continue;

      if (scored.confidence > bestScore) {
        bestScore = scored.confidence;
        best = {
          proposalKey,
          refundMasterId: refund.masterId,
          purchaseMasterId: purchase.masterId,
          refundDate: refund.date,
          purchaseDate: purchase.date,
          refundMerchant: refund.merchantDisplay || refund.merchantRaw,
          purchaseMerchant: purchase.merchantDisplay || purchase.merchantRaw,
          purchaseBucket: purchase.bucket,
          refundAmountCents: refund.amountUsdCents,
          purchaseAmountCents: Math.abs(purchase.amountUsdCents),
          confidence: scored.confidence,
          reasons: scored.reasons,
        };
      }
    }

    if (best) proposals.push(best);
  }

  proposals.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      a.refundDate.localeCompare(b.refundDate) ||
      a.proposalKey.localeCompare(b.proposalKey)
  );

  return proposals;
}

export type RefundNetContext = {
  creditsByBucket: ReadonlyMap<string, number>;
  creditsBySpendClass: ReadonlyMap<SpendClass, number>;
  linkedRefundMasterIds: ReadonlySet<string>;
};

export function buildRefundNetContext(
  lines: EffectiveLine[],
  links: RefundNetLinkInput[]
): RefundNetContext {
  const primaryLineByMaster = new Map<string, EffectiveLine>();
  for (const line of lines) {
    if (line.splitId != null) continue;
    if (!primaryLineByMaster.has(line.masterId)) {
      primaryLineByMaster.set(line.masterId, line);
    }
  }

  const creditsByBucket = new Map<string, number>();
  const creditsBySpendClass = new Map<SpendClass, number>();
  const linkedRefundMasterIds = new Set<string>();

  for (const link of links) {
    const refund = primaryLineByMaster.get(link.refundMasterId);
    const purchase = primaryLineByMaster.get(link.purchaseMasterId);
    if (!refund || !purchase) continue;
    if (refund.kind !== "refund_offset" || purchase.kind !== "expense") continue;
    linkedRefundMasterIds.add(link.refundMasterId);
    const credit = Math.min(
      refund.amountUsdCents,
      Math.abs(purchase.amountUsdCents)
    );
    if (credit <= 0) continue;
    creditsByBucket.set(
      purchase.bucket,
      (creditsByBucket.get(purchase.bucket) ?? 0) + credit
    );
    if (purchase.spendClass) {
      creditsBySpendClass.set(
        purchase.spendClass,
        (creditsBySpendClass.get(purchase.spendClass) ?? 0) + credit
      );
    }
  }

  return {
    creditsByBucket,
    creditsBySpendClass,
    linkedRefundMasterIds,
  };
}