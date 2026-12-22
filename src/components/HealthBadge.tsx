import clsx from "clsx";

export function HealthBadge({
  health,
  label,
}: {
  health: "green" | "red";
  label?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium",
        health === "green"
          ? "bg-health-green-bg text-health-green"
          : "bg-health-red-bg text-health-red"
      )}
    >
      <span
        className={clsx(
          "h-2 w-2 rounded-full",
          health === "green" ? "bg-health-green" : "bg-health-red"
        )}
      />
      {label ?? (health === "green" ? "On track" : "Needs attention")}
    </span>
  );
}