import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCAN_PATHS,
  findBannedSpacingInSource,
  scanPaths,
} from "../../../scripts/check-design-tokens.mjs";

function classNames(source: string) {
  return findBannedSpacingInSource(source).map((hit) => hit.className);
}

describe("check-design-tokens", () => {
  it("defaults to scanning shared UI primitives and PR 2–3 migrated files", () => {
    expect(DEFAULT_SCAN_PATHS).toEqual([
      "src/components/ui",
      "src/app/layout.tsx",
      "src/app/page.tsx",
      "src/app/ytd/page.tsx",
      "src/components/Nav.tsx",
      "src/components/Drawer.tsx",
      "src/components/HealthBadge.tsx",
      "src/components/ProgressRow.tsx",
      "src/components/SankeyDiagram.tsx",
      "src/components/SuggestedFixedExpensesPanel.tsx",
      "src/app/transactions/page.tsx",
      "src/app/import/page.tsx",
      "src/app/loans/page.tsx",
      "src/components/import",
      "src/components/loans",
    ]);
  });

  it("catches banned off-scale spacing classes", () => {
    const source = [
      'className="p-5"',
      'className="py-1.5"',
      'className="gap-2.5"',
      'className="mt-0.5"',
      'className="p-[18px]"',
    ].join("\n");

    expect(classNames(source)).toEqual([
      "p-5",
      "py-1.5",
      "gap-2.5",
      "mt-0.5",
      "p-[18px]",
    ]);
  });

  it("allows valid scale spacing and non-spacing sizes", () => {
    const source = [
      'className="p-4"',
      'className="p-6"',
      'className="gap-4"',
      'className="space-y-8"',
      'className="h-80"',
      'className="min-h-[44px]"',
      'className="px-3 py-2"',
    ].join("\n");

    expect(findBannedSpacingInSource(source)).toEqual([]);
  });

  it("reports no banned spacing in migrated design-system paths", () => {
    const hits = scanPaths(DEFAULT_SCAN_PATHS, path.resolve(__dirname, "../../.."));
    expect(hits).toEqual([]);
  });
});
