import { Button } from "@/components/ui/Button";
import {
  canAdvanceMtdMonth,
  formatYearMonthLabel,
  type YearMonth,
} from "@/lib/mtd-navigation";

export function MonthSwitcher({
  selected,
  navAnchor,
  onPrevious,
  onNext,
  onResetToReference,
}: {
  selected: YearMonth;
  navAnchor: YearMonth;
  onPrevious: () => void;
  onNext: () => void;
  onResetToReference: () => void;
}) {
  const atReference =
    selected.year === navAnchor.year && selected.month === navAnchor.month;
  const canNext = canAdvanceMtdMonth(selected, navAnchor);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className="inline-flex items-stretch rounded-lg border border-slate-200 bg-white shadow-sm"
        role="group"
        aria-label="Selected month"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-[44px] rounded-none rounded-l-lg border-r border-slate-200 px-3 sm:min-h-[36px]"
          onClick={onPrevious}
          aria-label="Previous month"
        >
          ←
        </Button>
        <span className="flex min-h-[44px] min-w-[10rem] items-center justify-center px-3 text-sm font-medium tabular-nums text-ink sm:min-h-[36px]">
          {formatYearMonthLabel(selected.year, selected.month)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-[44px] rounded-none rounded-r-lg border-l border-slate-200 px-3 sm:min-h-[36px]"
          onClick={onNext}
          disabled={!canNext}
          aria-label="Next month"
        >
          →
        </Button>
      </div>
      {!atReference ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onResetToReference}
        >
          Current month
        </Button>
      ) : null}
    </div>
  );
}