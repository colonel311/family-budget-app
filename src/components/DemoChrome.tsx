"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { isDemoMode } from "@/lib/demo-mode";

export function DemoChrome() {
  const [resetting, setResetting] = useState(false);

  if (!isDemoMode()) return null;

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-4 py-2 text-sm text-ink"
    >
      <p>Interactive Demo — sample data, changes stay in your browser</p>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={resetting}
        onClick={() => {
          setResetting(true);
          void import("@/lib/demo/store").then(({ resetDemoTables }) => {
            resetDemoTables();
            window.location.reload();
          });
        }}
      >
        {resetting ? "Resetting…" : "Reset demo data"}
      </Button>
    </div>
  );
}
