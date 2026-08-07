import { CLEARANCE_COLORS, CLEARANCE_LABELS } from "../../lib/constants";
import type { ClearanceTier } from "../../lib/types";

interface ClearanceBadgeProps {
  tier: ClearanceTier;
  size?: "sm" | "md";
}

export default function ClearanceBadge({ tier, size = "sm" }: ClearanceBadgeProps) {
  const color = CLEARANCE_COLORS[tier];
  const label = CLEARANCE_LABELS[tier];

  const sizeClasses = size === "sm" ? "text-[11px] px-2 py-0.5" : "text-xs px-2.5 py-1";

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium ${sizeClasses}`}
      style={{
        backgroundColor: `${color}1A`,
        color,
      }}
    >
      {label}
    </span>
  );
}