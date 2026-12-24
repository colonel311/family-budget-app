import clsx from "clsx";

const variantClassName = {
  page: "rounded-2xl p-6",
  compact: "rounded-xl p-4",
} as const;

export function Card({
  variant = "page",
  as: Component = "div",
  className,
  children,
  ...props
}: {
  variant?: "page" | "compact";
  as?: "section" | "div";
  className?: string;
  children?: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Component
      className={clsx(
        "border border-slate-200 bg-white",
        variantClassName[variant],
        className
      )}
      {...props}
    >
      {children}
    </Component>
  );
}
