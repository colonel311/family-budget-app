"use client";

import { CategorizationRulesEditor } from "@/components/rules/CategorizationRulesEditor";
import { PageHeader } from "@/components/ui";

export default function RulesPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Categorization rules"
        subtitle="Auto-assign buckets when merchant or description text contains your pattern."
      />
      <CategorizationRulesEditor />
    </div>
  );
}