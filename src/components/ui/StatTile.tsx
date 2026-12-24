import clsx from "clsx";

export function StatTile({
  label,
  value,
  helper,
  delta,
  className,
}: {
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
  delta?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("min-w-0", className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {label}
      </p>
      <p className="mt-1 text-[28px] font-semibold leading-9 tabular-nums text-ink">
        {value}
      </p>
      {delta ? (
        <p className="mt-1 text-sm tabular-nums text-ink">{delta}</p>
      ) : null}
      {helper ? (
        <p className="mt-1 text-xs text-ink-muted">{helper}</p>
      ) : null}
    </div>
  );
}
