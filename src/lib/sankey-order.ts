export type SankeyOrderNode = {
  id: string;
  label: string;
  valueCents: number;
};

export type SankeyOrderLink = {
  source: string;
  target: string;
  valueCents: number;
};

const PARENT_RANK: Record<string, number> = {
  discretionary: 0,
  committed: 1,
  one_off: 2,
  surplus: 100,
  deficit: 100,
};

function canonicalParentKey(id: string, label = ""): string {
  const key = id.trim().toLowerCase();
  const name = label.trim().toLowerCase();
  if (
    key === "surplus" ||
    key === "operating_surplus" ||
    name === "operating surplus" ||
    name === "surplus"
  ) {
    return "surplus";
  }
  if (
    key === "deficit" ||
    key === "operating_deficit" ||
    key === "operating-deficit" ||
    name === "operating deficit" ||
    name === "deficit"
  ) {
    return "deficit";
  }
  if (
    key === "discretionary" ||
    key === "variable" ||
    name === "discretionary"
  ) {
    return "discretionary";
  }
  if (key === "committed" || key === "fixed" || name === "committed") {
    return "committed";
  }
  if (
    key === "one_off" ||
    key === "one-off" ||
    key === "one-offs" ||
    name === "one-offs" ||
    name === "one-off"
  ) {
    return "one_off";
  }
  return key;
}

function parentRank(id: string, label = ""): number {
  const key = canonicalParentKey(id, label);
  return PARENT_RANK[key] ?? 50;
}

function isBalanceNode(node: SankeyOrderNode): boolean {
  const key = canonicalParentKey(node.id, node.label);
  return key === "surplus" || key === "deficit";
}

function compareParents(
  a: SankeyOrderNode,
  b: SankeyOrderNode,
  unknownOrder: Map<string, number>
): number {
  const rankA = parentRank(a.id, a.label);
  const rankB = parentRank(b.id, b.label);
  if (rankA !== rankB) return rankA - rankB;
  if (rankA === 50) {
    const unknownA = unknownOrder.get(canonicalParentKey(a.id, a.label)) ?? 0;
    const unknownB = unknownOrder.get(canonicalParentKey(b.id, b.label)) ?? 0;
    if (unknownA !== unknownB) return unknownA - unknownB;
  }
  return a.id.localeCompare(b.id);
}

function primaryParentId(
  leafId: string,
  links: SankeyOrderLink[],
  nodeById: Map<string, SankeyOrderNode>
): string | null {
  let best: SankeyOrderLink | null = null;
  for (const link of links) {
    if (link.target !== leafId || link.valueCents <= 0) continue;
    if (!best || link.valueCents > best.valueCents) {
      best = link;
      continue;
    }
    if (link.valueCents < best.valueCents) continue;
    const linkParent = nodeById.get(link.source);
    const bestParent = nodeById.get(best.source);
    const linkRank = parentRank(link.source, linkParent?.label);
    const bestRank = parentRank(best.source, bestParent?.label);
    if (linkRank < bestRank || (linkRank === bestRank && link.source < best.source)) {
      best = link;
    }
  }
  return best?.source ?? null;
}

/**
 * Produce a zero-crossing Sankey node/link order:
 * income, then top-level targets (discretionary, committed, one_off),
 * then leaves grouped by primary parent and sorted largest-to-smallest,
 * then surplus/deficit at the bottom.
 */
export function orderSankeyGraph(
  nodes: SankeyOrderNode[],
  links: SankeyOrderLink[]
): { nodes: SankeyOrderNode[]; links: SankeyOrderLink[] } {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const incomeTargets = new Set(
    links.filter((link) => link.source === "income").map((link) => link.target)
  );

  const unknownOrder = new Map<string, number>();
  for (const node of nodes) {
    if (!incomeTargets.has(node.id)) continue;
    const key = canonicalParentKey(node.id, node.label);
    if (PARENT_RANK[key] === undefined && !unknownOrder.has(key)) {
      unknownOrder.set(key, unknownOrder.size);
    }
  }

  const income = nodes.filter((node) => node.id === "income");
  const parents = nodes
    .filter((node) => incomeTargets.has(node.id) || isBalanceNode(node))
    .sort((a, b) => compareParents(a, b, unknownOrder));
  const flowParents = parents.filter((node) => !isBalanceNode(node));
  const balanceNodes = parents.filter((node) => isBalanceNode(node));

  const parentIds = new Set(parents.map((node) => node.id));
  const leaves = nodes.filter(
    (node) => node.id !== "income" && !parentIds.has(node.id)
  );

  const leavesByParent = new Map<string, SankeyOrderNode[]>();
  const orphanLeaves: SankeyOrderNode[] = [];
  for (const leaf of leaves) {
    const parentId = primaryParentId(leaf.id, links, nodeById);
    if (!parentId || !nodeById.has(parentId)) {
      orphanLeaves.push(leaf);
      continue;
    }
    const group = leavesByParent.get(parentId) ?? [];
    group.push(leaf);
    leavesByParent.set(parentId, group);
  }

  const orderedLeaves: SankeyOrderNode[] = [];
  for (const parent of [...flowParents, ...balanceNodes]) {
    const group = leavesByParent.get(parent.id) ?? [];
    group.sort((a, b) => {
      if (b.valueCents !== a.valueCents) return b.valueCents - a.valueCents;
      return a.label.localeCompare(b.label);
    });
    orderedLeaves.push(...group);
  }
  orphanLeaves.sort((a, b) => {
    if (b.valueCents !== a.valueCents) return b.valueCents - a.valueCents;
    return a.label.localeCompare(b.label);
  });
  orderedLeaves.push(...orphanLeaves);

  // Surplus/deficit are sinks, so they share the right-hand column with leaves.
  // Keep them last in the node list so d3-sankey draws them at the bottom.
  const orderedNodes = [
    ...income,
    ...flowParents,
    ...orderedLeaves,
    ...balanceNodes,
  ];
  const seen = new Set(orderedNodes.map((node) => node.id));
  for (const node of nodes) {
    if (!seen.has(node.id)) orderedNodes.push(node);
  }

  const nodeOrder = new Map(orderedNodes.map((node, index) => [node.id, index]));
  const orderedLinks = [...links].sort((a, b) => {
    const sourceDelta =
      (nodeOrder.get(a.source) ?? Number.MAX_SAFE_INTEGER) -
      (nodeOrder.get(b.source) ?? Number.MAX_SAFE_INTEGER);
    if (sourceDelta !== 0) return sourceDelta;
    return (
      (nodeOrder.get(a.target) ?? Number.MAX_SAFE_INTEGER) -
      (nodeOrder.get(b.target) ?? Number.MAX_SAFE_INTEGER)
    );
  });

  return { nodes: orderedNodes, links: orderedLinks };
}
