import {
  buildBucketSpendClassContextFromRows,
  resolveBucketSpendClass,
  spendClassLabel,
} from "@/lib/spend-class-compute";
import type { SpendClass } from "@/db/schema";

type BillAnchorRow = { bucket: string; name?: string };
type FundAnchorRow = { bucket: string; name?: string };

/** Draft settings shape used for fixed → discretionary guardrails. */
export type SettingsGuardrailSnapshot = {
  categoryLimits: {
    bucket: string;
    spendClass?: SpendClass | null;
  }[];
  recurringBills: BillAnchorRow[];
  sinkingFunds: FundAnchorRow[];
};

export type CommittedAnchorKind =
  | "recurring_bill"
  | "sinking_fund"
  | "category_limit";

export type CommittedAnchor = {
  kind: CommittedAnchorKind;
  label: string;
};

export type FixedSpendClassDemotion = {
  bucket: string;
  /** Short headline for lists and confirms. */
  summary: string;
};

function allBuckets(snapshot: SettingsGuardrailSnapshot): string[] {
  const names = new Set<string>();
  for (const row of snapshot.categoryLimits) {
    if (row.bucket.trim()) names.add(row.bucket.trim());
  }
  for (const bill of snapshot.recurringBills) {
    if (bill.bucket.trim()) names.add(bill.bucket.trim());
  }
  for (const fund of snapshot.sinkingFunds) {
    if (fund.bucket.trim()) names.add(fund.bucket.trim());
  }
  return [...names];
}

/** What still classifies this bucket as committed (fixed) in the draft. */
export function listCommittedAnchors(
  bucket: string,
  snapshot: SettingsGuardrailSnapshot
): CommittedAnchor[] {
  const anchors: CommittedAnchor[] = [];
  const bills = snapshot.recurringBills.filter(
    (b) => b.bucket.trim() === bucket
  );
  for (const bill of bills) {
    anchors.push({
      kind: "recurring_bill",
      label: `recurring bill “${bill.name?.trim() || bill.bucket}”`,
    });
  }

  const limit = snapshot.categoryLimits.find((l) => l.bucket === bucket);
  if (limit && (limit.spendClass ?? "variable") === "fixed") {
    anchors.push({
      kind: "category_limit",
      label: "committed category limit",
    });
  }

  const hasLimitRow = snapshot.categoryLimits.some((l) => l.bucket === bucket);
  if (!hasLimitRow) {
    for (const fund of snapshot.sinkingFunds.filter(
      (f) => f.bucket.trim() === bucket
    )) {
      anchors.push({
        kind: "sinking_fund",
        label: `sinking fund “${fund.name?.trim() || fund.bucket}”`,
      });
    }
  }

  return anchors;
}

export function isBucketCommitted(
  bucket: string,
  snapshot: SettingsGuardrailSnapshot
): boolean {
  const ctx = buildBucketSpendClassContextFromRows(snapshot);
  return resolveBucketSpendClass(bucket, ctx) === "fixed";
}

function demotionSummary(bucket: string): string {
  return `“${bucket}” will count as ${spendClassLabel("variable")} instead of ${spendClassLabel("fixed")} on MTD and cash-flow views.`;
}

/**
 * Buckets whose resolved spend class drops from committed to discretionary when
 * applying `after` instead of `before`.
 */
export function detectFixedSpendClassDemotions(
  before: SettingsGuardrailSnapshot,
  after: SettingsGuardrailSnapshot
): FixedSpendClassDemotion[] {
  const beforeCtx = buildBucketSpendClassContextFromRows(before);
  const afterCtx = buildBucketSpendClassContextFromRows(after);
  const buckets = new Set([...allBuckets(before), ...allBuckets(after)]);
  const demotions: FixedSpendClassDemotion[] = [];

  for (const bucket of buckets) {
    const wasFixed = resolveBucketSpendClass(bucket, beforeCtx) === "fixed";
    const nowFixed = resolveBucketSpendClass(bucket, afterCtx) === "fixed";
    if (wasFixed && !nowFixed) {
      demotions.push({
        bucket,
        summary: demotionSummary(bucket),
      });
    }
  }

  return demotions.sort((a, b) => a.bucket.localeCompare(b.bucket));
}

export function formatDemotionConfirmBody(
  demotions: FixedSpendClassDemotion[]
): string {
  if (demotions.length === 1) {
    return `${demotions[0].summary} Committed spend targets and bill tracking will no longer apply to this bucket.`;
  }
  const list = demotions.map((d) => d.bucket).join(", ");
  return `These buckets will move to discretionary spend: ${list}. Committed MTD totals and expectations will change.`;
}

export function formatBlockedDiscretionaryMove(
  bucket: string,
  anchors: CommittedAnchor[]
): string {
  const parts = anchors
    .filter((a) => a.kind !== "category_limit")
    .map((a) => a.label);
  if (parts.length === 0) {
    return `Could not move “${bucket}” to discretionary.`;
  }
  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `“${bucket}” stays committed while ${joined} ${parts.length === 1 ? "is" : "are"} linked. Remove or edit ${parts.length === 1 ? "it" : "them"} first, then move the category limit to discretionary.`;
}