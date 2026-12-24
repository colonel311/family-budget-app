"use client";

import { useRef } from "react";
import clsx from "clsx";

export type TabItem = {
  id: string;
  label: string;
  disabled?: boolean;
};

export function Tabs({
  tabs,
  value,
  onChange,
  "aria-label": ariaLabel = "Tabs",
  className,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  "aria-label"?: string;
  className?: string;
}) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const enabledIndexes = tabs
    .map((tab, index) => (tab.disabled ? -1 : index))
    .filter((index) => index >= 0);

  const focusTab = (index: number) => {
    const tab = tabs[index];
    if (!tab || tab.disabled) return;
    onChange(tab.id);
    tabRefs.current[index]?.focus();
  };

  const move = (currentIndex: number, direction: 1 | -1) => {
    if (enabledIndexes.length === 0) return;
    const position = enabledIndexes.indexOf(currentIndex);
    const nextPosition =
      position === -1
        ? 0
        : (position + direction + enabledIndexes.length) % enabledIndexes.length;
    focusTab(enabledIndexes[nextPosition]);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={clsx("flex flex-wrap gap-2", className)}
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            disabled={tab.disabled}
            className={clsx(
              "inline-flex min-h-[44px] items-center rounded-lg border px-4 py-2 text-sm font-medium sm:min-h-[36px]",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              "disabled:cursor-not-allowed disabled:opacity-60",
              selected
                ? "border-ink bg-ink text-white"
                : "border-slate-200 bg-white text-ink hover:bg-surface active:bg-slate-100"
            )}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                move(index, 1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                move(index, -1);
              } else if (event.key === "Home") {
                event.preventDefault();
                if (enabledIndexes[0] !== undefined) {
                  focusTab(enabledIndexes[0]);
                }
              } else if (event.key === "End") {
                event.preventDefault();
                const last = enabledIndexes[enabledIndexes.length - 1];
                if (last !== undefined) focusTab(last);
              }
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
