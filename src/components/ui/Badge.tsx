import clsx from "clsx";

const variantClassName = {
  positive: "bg-positive-bg text-positive",
  warning: "bg-warning-bg text-warning",
  destructive: "bg-destructive-bg text-destructive",
  neutral: "bg-surface-subtle text-ink-muted",
} as const;

export function Badge({
  variant = "neutral",
  icon,
  children,
  className,
}: {
  variant?: "positive" | "warning" | "destructive" | "neutral";
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium",
        variantClassName[variant],
        className
      )}
    >
      {icon ?? (
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-current"
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
