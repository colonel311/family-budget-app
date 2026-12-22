"use client";

import clsx from "clsx";

export type IntakeTab = "bulk" | "single" | "loans";

const TABS: { id: IntakeTab; label: string; subtitle: string }[] = [
  {
    id: "bulk",
    label: "Bulk transactions",
    subtitle: "CSV bank export",
  },
  {
    id: "single",
    label: "Single transaction",
    subtitle: "One manual row",
  },
  {
    id: "loans",
    label: "Loans",
    subtitle: "Loan setup form",
  },
];

export function IntakeTabs({
  active,
  onChange,
}: {
  active: IntakeTab;
  onChange: (tab: IntakeTab) => void;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={clsx(
            "rounded-xl px-4 py-3 text-left ring-1 transition",
            active === tab.id
              ? "bg-ink text-white ring-ink"
              : "bg-white text-ink ring-slate-200 hover:ring-slate-300"
          )}
        >
          <span className="block text-sm font-medium">{tab.label}</span>
          <span
            className={clsx(
              "block text-xs",
              active === tab.id ? "text-white/80" : "text-ink-muted"
            )}
          >
            {tab.subtitle}
          </span>
        </button>
      ))}
    </div>
  );
}