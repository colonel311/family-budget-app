import clsx from "clsx";

const variantClassName = {
  primary:
    "border border-ink bg-ink text-white hover:bg-ink/90 active:bg-ink disabled:border-ink/40 disabled:bg-ink/40",
  secondary:
    "border border-slate-200 bg-white text-ink hover:bg-surface active:bg-slate-100 disabled:text-ink-muted",
  ghost:
    "border border-transparent bg-transparent text-ink hover:bg-surface active:bg-slate-100 disabled:text-ink-muted",
  destructive:
    "border border-health-red bg-health-red text-white hover:bg-health-red/90 active:bg-health-red disabled:border-health-red/40 disabled:bg-health-red/40",
} as const;

const sizeClassName = {
  md: "px-4 py-2 text-sm",
  sm: "px-3 py-2 text-sm",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "md" | "sm";
}) {
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg font-medium transition-colors sm:min-h-[36px]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        "disabled:cursor-not-allowed disabled:opacity-60",
        variantClassName[variant],
        sizeClassName[size],
        className
      )}
      {...props}
    />
  );
}
