"use client";

import clsx from "clsx";
import { formatUsd } from "@/lib/money";
import { HealthBadge } from "./HealthBadge";

export function ProgressRow({
  label,
  spentCents,
  limitCents,
  pctUsed,
  pctElapsed,
  health,
  onClick,
}: {
  label: string;
  spentCents: number;
  limitCents: number;
  pctUsed: number;
  pctElapsed: number;
  health: "green" | "red";
  onClick?: () => void;
}) {
  const width = Math.min(100, pctUsed);
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl bg-white p-4 text-left ring-1 ring-slate-200 transition hover:ring-slate-300"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-medium text-ink">{label}</span>
        <HealthBadge health={health} />
      </div>
      <div className="mb-1 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={clsx(
            "h-full rounded-full",
            health === "green" ? "bg-health-green" : "bg-health-red"
          )}
          style={{ width: `${width}%` }}
        />
      </div>
      <p className="text-sm text-ink-muted">
        {formatUsd(spentCents)} of {formatUsd(limitCents)} · {pctUsed.toFixed(0)}% used ·{" "}
        {pctElapsed.toFixed(0)}% of month elapsed
      </p>
    </button>
  );
}