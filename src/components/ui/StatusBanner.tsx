import clsx from "clsx";

const variantClassName = {
  info: "border-border bg-surface-subtle text-ink",
  positive: "border-positive/20 bg-positive-bg text-positive",
  warning: "border-warning/20 bg-warning-bg text-warning",
  destructive: "border-destructive/20 bg-destructive-bg text-destructive",
} as const;

function BannerIcon({
  variant,
}: {
  variant: "info" | "positive" | "warning" | "destructive";
}) {
  const path =
    variant === "positive"
      ? "M5 10.5 8.5 14 15 6.5"
      : variant === "warning"
        ? "M10 6.5v5M10 14h.01"
        : variant === "destructive"
          ? "M7 7l6 6M13 7l-6 6"
          : "M10 9v5M10 6.5h.01";

  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="10" cy="10" r="7.25" />
      <path d={path} />
    </svg>
  );
}

export function StatusBanner({
  variant = "info",
  title,
  children,
  className,
}: {
  variant?: "info" | "positive" | "warning" | "destructive";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={variant === "destructive" ? "alert" : "status"}
      className={clsx(
        "flex items-start gap-3 rounded-xl border p-4 text-sm",
        variantClassName[variant],
        className
      )}
    >
      <BannerIcon variant={variant} />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? "mt-1" : undefined}>{children}</div>
      </div>
    </div>
  );
}
