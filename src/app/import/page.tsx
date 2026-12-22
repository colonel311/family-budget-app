"use client";

import { Suspense, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IntakeTabs, type IntakeTab } from "@/components/import/IntakeTabs";
import { BulkTransactionsPanel } from "@/components/import/BulkTransactionsPanel";
import { SingleTransactionPanel } from "@/components/import/SingleTransactionPanel";
import { LoanIntakePanel } from "@/components/import/LoanIntakePanel";

function ImportPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tab = (searchParams.get("tab") as IntakeTab) || "bulk";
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
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Import &amp; intake</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Choose how you want to add data — bank CSV, one-off row, or loan setup.
          Imports append to your local <code className="text-xs">data/budget.db</code>{" "}
          (back up from Settings).
        </p>
      </div>

      <IntakeTabs active={tab} onChange={setTab} />

      <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <h3 className="mb-4 font-medium text-ink">{title}</h3>
        {tab === "bulk" && <BulkTransactionsPanel />}
        {tab === "single" && <SingleTransactionPanel />}
        {tab === "loans" && (
          <LoanIntakePanel editingId={Number.isFinite(editingId) ? editingId : null} />
        )}
      </section>
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
      <ImportPageInner />
    </Suspense>
  );
}