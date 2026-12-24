"use client";

import { useMemo, useState } from "react";
import { sankey, sankeyLinkHorizontal } from "d3-sankey";
import { formatUsd } from "@/lib/money";
import { orderSankeyGraph } from "@/lib/sankey-order";
import { EmptyState } from "@/components/ui";

type NodeIn = { id: string; label: string; valueCents: number };
type LinkIn = { source: string; target: string; valueCents: number };

const CHART = {
  inflow: "#1b7f5a",
  outflow: "#c03530",
  net: "#1a1f2e",
  target: "#2563eb",
  neutral: "#64748b",
} as const;

const CHART_WIDTH = 840;
const CHART_HEIGHT = 420;
const MARGIN = { top: 24, right: 48, bottom: 24, left: 48 };
const LABEL_FONT_SIZE = 12;

function nodeFill(id: string) {
  if (id === "income") return CHART.inflow;
  if (id === "surplus") return CHART.net;
  if (id === "one_off") return CHART.outflow;
  return CHART.neutral;
}

export function SankeyDiagram({
  nodes,
  links,
  onNodeClick,
}: {
  nodes: NodeIn[];
  links: LinkIn[];
  onNodeClick?: (nodeId: string, label: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const income = nodes.find((n) => n.id === "income")?.valueCents ?? 1;

  const layout = useMemo(() => {
    if (nodes.length === 0) return null;
    const ordered = orderSankeyGraph(nodes, links);
    const nodeIndex = new Map(ordered.nodes.map((n, i) => [n.id, i]));
    type SankeyNodeDatum = { name: string };
    type SankeyLinkDatum = {
      source: number;
      target: number;
      value: number;
    };
    const sn: SankeyNodeDatum[] = ordered.nodes.map((n) => ({ name: n.id }));
    const sl: SankeyLinkDatum[] = ordered.links
      .filter((l) => l.valueCents > 0)
      .map((l) => ({
        source: nodeIndex.get(l.source) ?? 0,
        target: nodeIndex.get(l.target) ?? 0,
        value: l.valueCents / 100,
      }));
    if (sl.length === 0) return null;
    const sk = sankey<SankeyNodeDatum, SankeyLinkDatum>()
      .nodeWidth(12)
      .nodePadding(18)
      .nodeSort(null)
      .linkSort(null)
      .extent([
        [MARGIN.left, MARGIN.top],
        [CHART_WIDTH - MARGIN.right, CHART_HEIGHT - MARGIN.bottom],
      ]);
    return sk({ nodes: sn, links: sl });
  }, [nodes, links]);

  const activeId = hover ?? focused;

  if (!layout) {
    return (
      <EmptyState
        title="No income flow to show"
        description="Year-to-date income and spending will appear here once the ledger has activity."
      />
    );
  }

  return (
    <div className="relative overflow-x-auto rounded-xl border border-slate-200 bg-white p-4">
      <p className="mb-3 text-xs text-ink-muted sm:hidden">
        Swipe sideways to see every category.
      </p>
      <svg
        role="img"
        aria-label="Year-to-date income flow from income to spending categories and operating surplus"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="h-auto w-full"
        style={{ minWidth: CHART_WIDTH }}
      >
        {layout.links.map((link, i) => {
          const path = sankeyLinkHorizontal()(link);
          if (!path) return null;
          const sId = (link.source as { name: string }).name;
          const tId = (link.target as { name: string }).name;
          const dim =
            activeId && activeId !== sId && activeId !== tId ? 0.15 : 0.45;
          return (
            <path
              key={i}
              d={path}
              fill="none"
              stroke={CHART.neutral}
              strokeOpacity={dim}
              strokeWidth={Math.max(1, link.width ?? 1)}
            />
          );
        })}
        {layout.nodes.map((node) => {
          const id = (node as { name: string }).name;
          const label =
            nodes.find((n) => n.id === id)?.label ?? id.replace("bucket:", "");
          const val = nodes.find((n) => n.id === id)?.valueCents ?? 0;
          const pct = income ? (val / income) * 100 : 0;
          const nodeWidth = (node.x1 ?? 0) - (node.x0 ?? 0);
          const nodeHeight = (node.y1 ?? 0) - (node.y0 ?? 0);
          const maxX0 = Math.max(...layout.nodes.map((n) => n.x0 ?? 0));
          const isRightColumn = (node.x0 ?? 0) >= maxX0 - 1;
          const isActive = !activeId || activeId === id;
          return (
            <g
              key={id}
              transform={`translate(${node.x0},${node.y0})`}
              tabIndex={0}
              role="button"
              aria-label={`${label}: ${formatUsd(val)} (${pct.toFixed(1)}% of income)`}
              onMouseEnter={() => setHover(id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setFocused(id)}
              onBlur={() => setFocused(null)}
              onClick={() => onNodeClick?.(id, label)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onNodeClick?.(id, label);
                }
              }}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <title>
                {label}: {formatUsd(val)} ({pct.toFixed(1)}% of income)
              </title>
              <rect
                width={nodeWidth}
                height={Math.max(nodeHeight, 1)}
                fill={nodeFill(id)}
                rx={2}
                opacity={isActive ? 0.9 : 0.45}
                stroke={focused === id ? CHART.target : "none"}
                strokeWidth={focused === id ? 2 : 0}
              />
              <text
                x={isRightColumn ? -8 : nodeWidth + 8}
                y={nodeHeight / 2}
                textAnchor={isRightColumn ? "end" : "start"}
                dominantBaseline="middle"
                className="fill-ink"
                style={{
                  fontSize: LABEL_FONT_SIZE,
                  paintOrder: "stroke",
                  stroke: "#ffffff",
                  strokeWidth: 3,
                }}
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className="absolute bottom-3 left-3 rounded-lg bg-ink px-3 py-2 text-xs tabular-nums text-white shadow">
          {(() => {
            const n = nodes.find((x) => x.id === hover);
            if (!n) return null;
            const pct = income ? (n.valueCents / income) * 100 : 0;
            return `${n.label}: ${formatUsd(n.valueCents)} (${pct.toFixed(1)}% of YTD income)`;
          })()}
        </div>
      )}
    </div>
  );
}
