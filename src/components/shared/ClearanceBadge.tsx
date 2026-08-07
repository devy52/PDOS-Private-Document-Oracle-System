import { CLEARANCE_SHORT_LABELS, CLEARANCE_LABELS, CLEARANCE_COLORS } from '../../lib/constants'
import type { ClearanceTier } from '../../lib/types'

interface Props {
  tier: ClearanceTier
  className?: string
}

export default function ClearanceBadge({ tier, className = '' }: Props) {
  const shortLabel = CLEARANCE_SHORT_LABELS[tier] ?? tier
  const fullLabel = CLEARANCE_LABELS[tier] ?? tier
  const colorClass = CLEARANCE_COLORS[tier] ?? 'text-muted bg-surface-low border-border'

  return (
    <span
      className={`group relative inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border cursor-default ${colorClass} ${className}`}
    >
      {shortLabel}
      {/* Tooltip on hover */}
      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-md bg-surface-low border border-border text-[11px] text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-10 shadow-lg">
        {fullLabel}
        {/* Arrow */}
        <span className="absolute top-full left-1/2 -translate-x-1/2 -mt-px w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-border" />
      </span>
    </span>
  )
}