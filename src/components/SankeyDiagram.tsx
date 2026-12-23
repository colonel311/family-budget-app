"use client";

import { useMemo, useState } from "react";
import { sankey, sankeyLinkHorizontal } from "d3-sankey";
import { formatUsd } from "@/lib/money";

type NodeIn = { id: string; label: string; valueCents: number };
type LinkIn = { source: string; target: string; valueCents: number };

const CHART_WIDTH = 680;
const CHART_HEIGHT = 360;
const MARGIN = { top: 22, right: 16, bottom: 12, left: 12 };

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
  const income = nodes.find((n) => n.id === "income")?.valueCents ?? 1;

  const layout = useMemo(() => {
    const nodeIndex = new Map(nodes.map((n, i) => [n.id, i]));
    type SankeyNodeDatum = { name: string };
    type SankeyLinkDatum = {
      source: number;
      target: number;
      value: number;
    };
    const sn: SankeyNodeDatum[] = nodes.map((n) => ({ name: n.id }));
    const sl: SankeyLinkDatum[] = links
      .filter((l) => l.valueCents > 0)
      .map((l) => ({
        source: nodeIndex.get(l.source) ?? 0,
        target: nodeIndex.get(l.target) ?? 0,
        value: l.valueCents / 100,
      }));
    const sk = sankey<SankeyNodeDatum, SankeyLinkDatum>()
      .nodeWidth(12)
      .nodePadding(18)
      .extent([
        [MARGIN.left, MARGIN.top],
        [CHART_WIDTH - MARGIN.right, CHART_HEIGHT - MARGIN.bottom],
      ]);
    return sk({ nodes: sn, links: sl });
  }, [nodes, links]);

  const activeId = hover;

  return (
    <div className="relative overflow-x-auto rounded-xl bg-white p-2 ring-1 ring-slate-200">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="h-auto w-full min-w-[500px]"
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
              stroke="#94a3b8"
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
          return (
            <g
              key={id}
              transform={`translate(${node.x0},${node.y0})`}
              onMouseEnter={() => setHover(id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onNodeClick?.(id, label)}
              className="cursor-pointer"
            >
              <title>
                {label}: {formatUsd(val)} ({pct.toFixed(1)}% of income)
              </title>
              <rect
                width={nodeWidth}
                height={nodeHeight}
                fill={id === "income" ? "#1b7f5a" : id === "surplus" ? "#3b82f6" : "#64748b"}
                rx={2}
                opacity={activeId && activeId !== id ? 0.45 : 0.9}
              />
              <text
                x={isRightColumn ? -6 : nodeWidth + 6}
                y={nodeHeight / 2}
                textAnchor={isRightColumn ? "end" : "start"}
                dominantBaseline="middle"
                className="fill-ink text-[10px]"
                style={{
                  fontSize: 10,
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
        <div className="absolute bottom-3 left-3 rounded-md bg-ink px-3 py-2 text-xs text-white shadow">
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