"use client";

import clsx from "clsx";
import { formatUsd } from "@/lib/money";
import { Card } from "@/components/ui";
import { HealthBadge } from "./HealthBadge";

export function ProgressRow({
  label,
  spentCents,
  limitCents,
  pctUsed,
  pctElapsed,
  health,
  onClick,
  showMonthPace = true,
}: {
  label: string;
  spentCents: number;
  limitCents: number;
  pctUsed: number;
  pctElapsed: number;
  health: "green" | "red";
  onClick?: () => void;
  /** When false, omits month-elapsed pacing (committed / expected totals). */
  showMonthPace?: boolean;
}) {
  const width = Math.min(100, pctUsed);

  const activate = () => {
    onClick?.();
  };

  return (
    <Card
      variant="compact"
      role="button"
      tabIndex={0}
      onClick={activate}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      }}
      className={clsx(
        "w-full cursor-pointer text-left transition-colors",
        "hover:bg-surface active:bg-slate-100",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-medium text-ink">{label}</span>
        <HealthBadge health={health} />
      </div>
      <div className="mb-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={clsx(
            "h-full rounded-full",
            health === "green" ? "bg-health-green" : "bg-health-red",
          )}
          style={{ width: `${width}%` }}
        />
      </div>
      <p className="text-sm tabular-nums text-ink-muted">
        {formatUsd(spentCents)} of {formatUsd(limitCents)} ·{" "}
        {pctUsed.toFixed(0)}% of {showMonthPace ? "limit" : "expected"}
        {showMonthPace
          ? ` · ${pctElapsed.toFixed(0)}% of month elapsed`
          : null}
      </p>
    </Card>
  );
}
