import { describe, expect, it } from "vitest";
import {
  detectFixedSpendClassDemotions,
  formatBlockedDiscretionaryMove,
  isBucketCommitted,
  listCommittedAnchors,
  type SettingsGuardrailSnapshot,
} from "./fixed-category-guardrail";

function snap(
  partial: Partial<SettingsGuardrailSnapshot> = {}
): SettingsGuardrailSnapshot {
  return {
    categoryLimits: partial.categoryLimits ?? [],
    recurringBills: partial.recurringBills ?? [],
    sinkingFunds: partial.sinkingFunds ?? [],
  };
}

describe("fixed-category guardrail", () => {
  it("detects demotion when committed limit becomes discretionary", () => {
    const before = snap({
      categoryLimits: [
        { bucket: "Internet", spendClass: "fixed" },
        { bucket: "Groceries", spendClass: "variable" },
      ],
    });
    const after = snap({
      categoryLimits: [
        { bucket: "Internet", spendClass: "variable" },
        { bucket: "Groceries", spendClass: "variable" },
      ],
    });
    const demotions = detectFixedSpendClassDemotions(before, after);
    expect(demotions.map((d) => d.bucket)).toEqual(["Internet"]);
  });

  it("detects demotion when the only recurring bill for a bucket is removed", () => {
    const before = snap({
      recurringBills: [{ bucket: "Internet", name: "Comcast" }],
    });
    const after = snap({ recurringBills: [] });
    const demotions = detectFixedSpendClassDemotions(before, after);
    expect(demotions.map((d) => d.bucket)).toEqual(["Internet"]);
  });

  it("does not demote when bill is removed but fixed category limit remains", () => {
    const before = snap({
      categoryLimits: [{ bucket: "Internet", spendClass: "fixed" }],
      recurringBills: [{ bucket: "Internet", name: "Comcast" }],
    });
    const after = snap({
      categoryLimits: [{ bucket: "Internet", spendClass: "fixed" }],
      recurringBills: [],
    });
    expect(detectFixedSpendClassDemotions(before, after)).toHaveLength(0);
  });

  it("detects demotion when bill bucket is retargeted away from old bucket", () => {
    const before = snap({
      recurringBills: [{ bucket: "Internet", name: "Comcast" }],
    });
    const after = snap({
      recurringBills: [{ bucket: "Streaming", name: "Comcast" }],
    });
    const demotions = detectFixedSpendClassDemotions(before, after);
    expect(demotions.map((d) => d.bucket)).toEqual(["Internet"]);
    expect(isBucketCommitted("Streaming", after)).toBe(true);
  });

  it("detects demotion when sinking fund anchor is removed and no limit row exists", () => {
    const before = snap({
      sinkingFunds: [{ bucket: "Gifts", name: "Holiday gifts" }],
    });
    const after = snap({ sinkingFunds: [] });
    expect(detectFixedSpendClassDemotions(before, after).map((d) => d.bucket)).toEqual([
      "Gifts",
    ]);
  });

  it("lists anchors for a bill-backed committed bucket", () => {
    const anchors = listCommittedAnchors(
      "Internet",
      snap({
        categoryLimits: [{ bucket: "Internet", spendClass: "fixed" }],
        recurringBills: [{ bucket: "Internet", name: "Comcast" }],
      })
    );
    expect(anchors.map((a) => a.kind).sort()).toEqual([
      "category_limit",
      "recurring_bill",
    ]);
  });

  it("blocks discretionary move copy names non-limit anchors", () => {
    const message = formatBlockedDiscretionaryMove(
      "Internet",
      listCommittedAnchors(
        "Internet",
        snap({
          recurringBills: [{ bucket: "Internet", name: "Comcast" }],
        })
      )
    );
    expect(message).toMatch(/Comcast/);
    expect(message).toMatch(/stays committed/);
  });
});