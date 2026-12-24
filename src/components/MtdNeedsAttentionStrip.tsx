import Link from "next/link";
import { StatusBanner } from "@/components/ui";
import type { MtdAttentionItem } from "@/lib/mtd-needs-attention";

export function MtdNeedsAttentionStrip({
  items,
}: {
  items: MtdAttentionItem[];
}) {
  if (items.length === 0) return null;

  return (
    <StatusBanner variant="warning" title="Needs attention">
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="font-medium text-warning underline-offset-2 hover:underline"
            >
              {item.title}
            </Link>
            <span className="text-ink-muted"> — {item.detail}</span>
          </li>
        ))}
      </ul>
    </StatusBanner>
  );
}