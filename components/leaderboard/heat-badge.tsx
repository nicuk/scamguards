import { ShieldAlert } from "lucide-react";
import { heatLabel, type HeatLevel } from "@/lib/trust";

// Same colours as the heat pill on /check/[type]/[id]
const HEAT_COLORS: Record<HeatLevel, string> = {
  CRITICAL: "bg-red-500/10 text-red-700 border-red-500/30",
  HIGH: "bg-orange-500/10 text-orange-700 border-orange-500/30",
  MEDIUM: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30",
  LOW: "bg-blue-500/10 text-blue-700 border-blue-500/30",
};

export function HeatBadge({
  level,
  lang = "en",
  className = "",
}: {
  level: HeatLevel;
  lang?: "en" | "ms";
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold uppercase tracking-wide whitespace-nowrap ${HEAT_COLORS[level]} ${className}`}
    >
      <ShieldAlert className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
      {heatLabel(level, lang)}
    </span>
  );
}
