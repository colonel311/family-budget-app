"use client";

import { Suspense, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IntakeTabs, type IntakeTab } from "@/components/import/IntakeTabs";
import { BulkTransactionsPanel } from "@/components/import/BulkTransactionsPanel";
import { SingleTransactionPanel } from "@/components/import/SingleTransactionPanel";
import { LoanIntakePanel } from "@/components/import/LoanIntakePanel";
import { Card, LoadingState, PageHeader } from "@/components/ui";

const INTAKE_TABS: IntakeTab[] = ["bulk", "single", "loans"];

function ImportPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const requestedTab = searchParams.get("tab");
  const tab: IntakeTab = INTAKE_TABS.includes(requestedTab as IntakeTab)
    ? (requestedTab as IntakeTab)
    : "bulk";
  const editParam = searchParams.get("edit");
  const editingId = editParam ? Number(editParam) : null;

  const setTab = useCallback(
    (next: IntakeTab) => {
      const params = new URLSearchParams();
      params.set("tab", next);
      router.replace(`/import?${params.toString()}`);
    },
    [router]
  );

  const title = useMemo(() => {
    if (tab === "loans" && editingId) return "Update loan setup";
    if (tab === "loans") return "Add a loan";
    if (tab === "single") return "Add one transaction";
    return "Import bulk transactions";
  }, [tab, editingId]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Import & intake"
        subtitle="Choose how you want to add data — bank CSV, one-off row, or loan setup. Imports append to your local data/budget.db (back up from Settings)."
      />

      <IntakeTabs active={tab} onChange={setTab} />

      <Card
        as="section"
        variant="page"
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
      >
        <h2 className="mb-4 text-lg font-semibold text-ink">{title}</h2>
        {tab === "bulk" && <BulkTransactionsPanel />}
        {tab === "single" && <SingleTransactionPanel />}
        {tab === "loans" && (
          <LoanIntakePanel
            editingId={Number.isFinite(editingId) ? editingId : null}
          />
        )}
      </Card>
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <PageHeader title="Import & intake" />
          <LoadingState label="Loading import…" />
        </div>
      }
    >
      <ImportPageInner />
    </Suspense>
  );
}
