import { describe, expect, it } from "vitest";
import { orderSankeyGraph, type SankeyOrderLink, type SankeyOrderNode } from "./sankey-order";

const nodes: SankeyOrderNode[] = [
  { id: "income", label: "Income", valueCents: 100_000 },
  { id: "fixed", label: "Committed", valueCents: 40_000 },
  { id: "variable", label: "Discretionary", valueCents: 25_000 },
  { id: "one_off", label: "One-offs", valueCents: 5_000 },
  { id: "surplus", label: "Operating surplus", valueCents: 30_000 },
  { id: "bucket:Dining Out", label: "Dining Out", valueCents: 8_000 },
  { id: "bucket:Mortgage", label: "Mortgage", valueCents: 22_000 },
  { id: "bucket:Groceries", label: "Groceries", valueCents: 12_000 },
  { id: "bucket:Utilities", label: "Utilities", valueCents: 10_000 },
  { id: "bucket:Gas", label: "Gas", valueCents: 5_000 },
  { id: "bucket:Medical", label: "Medical", valueCents: 5_000 },
  { id: "bucket:Auto Insurance", label: "Auto Insurance", valueCents: 8_000 },
];

const links: SankeyOrderLink[] = [
  { source: "income", target: "fixed", valueCents: 40_000 },
  { source: "income", target: "variable", valueCents: 25_000 },
  { source: "income", target: "one_off", valueCents: 5_000 },
  { source: "income", target: "surplus", valueCents: 30_000 },
  { source: "variable", target: "bucket:Dining Out", valueCents: 8_000 },
  { source: "fixed", target: "bucket:Mortgage", valueCents: 22_000 },
  { source: "variable", target: "bucket:Groceries", valueCents: 12_000 },
  { source: "fixed", target: "bucket:Utilities", valueCents: 10_000 },
  { source: "variable", target: "bucket:Gas", valueCents: 5_000 },
  { source: "one_off", target: "bucket:Medical", valueCents: 5_000 },
  { source: "fixed", target: "bucket:Auto Insurance", valueCents: 8_000 },
];

function leafIds(orderedNodes: SankeyOrderNode[]): string[] {
  return orderedNodes
    .filter((node) => node.id.startsWith("bucket:"))
    .map((node) => node.id);
}

describe("orderSankeyGraph", () => {
  it("orders top-level targets discretionary, committed, one-offs, then surplus", () => {
    const ordered = orderSankeyGraph(nodes, links);
    expect(ordered.nodes.map((node) => node.id).slice(0, 4)).toEqual([
      "income",
      "variable",
      "fixed",
      "one_off",
    ]);
    expect(ordered.nodes.at(-1)?.id).toBe("surplus");
  });

  it("places a deficit node at the bottom", () => {
    const deficitNodes: SankeyOrderNode[] = nodes.map((node) =>
      node.id === "surplus"
        ? { id: "deficit", label: "Operating deficit", valueCents: 12_000 }
        : node
    );
    const deficitLinks: SankeyOrderLink[] = links.map((link) =>
      link.target === "surplus"
        ? { source: "income", target: "deficit", valueCents: 12_000 }
        : link
    );
    const ordered = orderSankeyGraph(deficitNodes, deficitLinks);
    expect(ordered.nodes.map((node) => node.id).slice(0, 4)).toEqual([
      "income",
      "variable",
      "fixed",
      "one_off",
    ]);
    expect(ordered.nodes.at(-1)?.id).toBe("deficit");
    expect(leafIds(ordered.nodes)).toEqual([
      "bucket:Groceries",
      "bucket:Dining Out",
      "bucket:Gas",
      "bucket:Mortgage",
      "bucket:Utilities",
      "bucket:Auto Insurance",
      "bucket:Medical",
    ]);
  });

  it("keeps discretionary, committed, and one-off children contiguous and largest-first", () => {
    const ordered = orderSankeyGraph(nodes, links);
    expect(leafIds(ordered.nodes)).toEqual([
      "bucket:Groceries",
      "bucket:Dining Out",
      "bucket:Gas",
      "bucket:Mortgage",
      "bucket:Utilities",
      "bucket:Auto Insurance",
      "bucket:Medical",
    ]);
  });

  it("assigns a dual-parent leaf to the larger incoming link", () => {
    const dualNodes: SankeyOrderNode[] = [
      ...nodes,
      { id: "bucket:Travel", label: "Travel", valueCents: 9_000 },
    ];
    const dualLinks: SankeyOrderLink[] = [
      ...links,
      { source: "variable", target: "bucket:Travel", valueCents: 2_000 },
      { source: "one_off", target: "bucket:Travel", valueCents: 7_000 },
    ];
    const ordered = orderSankeyGraph(dualNodes, dualLinks);
    const ids = leafIds(ordered.nodes);
    expect(ids.indexOf("bucket:Travel")).toBeGreaterThan(
      ids.indexOf("bucket:Auto Insurance")
    );
    expect(ids.slice(-2)).toEqual(["bucket:Travel", "bucket:Medical"]);
  });

  it("sorts links by source order, then target order", () => {
    const ordered = orderSankeyGraph(nodes, links);
    const index = new Map(ordered.nodes.map((node, i) => [node.id, i]));
    const pairs = ordered.links.map((link) => [
      index.get(link.source) ?? -1,
      index.get(link.target) ?? -1,
    ]);
    const sorted = [...pairs].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(pairs).toEqual(sorted);
  });
});
