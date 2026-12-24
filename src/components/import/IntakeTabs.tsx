"use client";

import { Tabs } from "@/components/ui";

export type IntakeTab = "bulk" | "single" | "loans";

const TABS: { id: IntakeTab; label: string }[] = [
  { id: "bulk", label: "Bulk transactions" },
  { id: "single", label: "Single transaction" },
  { id: "loans", label: "Loans" },
];

export function IntakeTabs({
  active,
  onChange,
}: {
  active: IntakeTab;
  onChange: (tab: IntakeTab) => void;
}) {
  return (
    <Tabs
      aria-label="Import method"
      tabs={TABS}
      value={active}
      onChange={(id) => onChange(id as IntakeTab)}
    />
  );
}
