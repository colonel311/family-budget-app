"use client";

import { Button, StatusBanner } from "@/components/ui";
import {
  formatDemotionConfirmBody,
  type FixedSpendClassDemotion,
} from "@/lib/fixed-category-guardrail";

type Props = {
  demotions: FixedSpendClassDemotion[];
  onConfirm: () => void;
  onCancel: () => void;
  confirming?: boolean;
  confirmLabel?: string;
};

export function FixedDemotionConfirmBanner({
  demotions,
  onConfirm,
  onCancel,
  confirming = false,
  confirmLabel = "Yes, move to discretionary",
}: Props) {
  if (demotions.length === 0) return null;

  return (
    <StatusBanner variant="warning" title="Move committed spend to discretionary?">
      <p>{formatDemotionConfirmBody(demotions)}</p>
      <ul className="mt-2 list-inside list-disc space-y-1">
        {demotions.map((d) => (
          <li key={d.bucket}>{d.summary}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={confirming}
          onClick={onConfirm}
        >
          {confirming ? "Saving…" : confirmLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={confirming}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </StatusBanner>
  );
}