import { Badge } from "@/components/ui";

export function HealthBadge({
  health,
  label,
}: {
  health: "green" | "red";
  label?: string;
}) {
  return (
    <Badge variant={health === "green" ? "positive" : "destructive"}>
      {label ?? (health === "green" ? "On track" : "Needs attention")}
    </Badge>
  );
}
