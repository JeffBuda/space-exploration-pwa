import { StatusBadge } from '@/components/elements/StatusBadge';
import { feasibilityLine } from '@/lib/contractDecision';
import type { Feasibility, StatusChip } from '@/lib/contractView';
import type { TripEstimate } from '@/lib/contractTrip';
import { cn } from '@/lib/utils';

/** Desktop chips are 20px tall like the HUD counters instead of the 28px mobile badge. */
const DENSE_BADGE = 'xl:h-5 xl:px-1.5';

export function ContractStatusChip({ chip }: { chip: StatusChip }) {
  return (
    <StatusBadge tone={chip.tone} compact className={DENSE_BADGE}>
      {chip.label}
    </StatusBadge>
  );
}

/** Marks a contract whose destination is a stop on the plotted route or saved course. */
export function OnTheWayBadge() {
  return (
    <StatusBadge tone="action" compact className={DENSE_BADGE}>
      ★ On the way
    </StatusBadge>
  );
}

/** Plain-language facts about a contract: how far, how long, what to carry. */
export function ContractTags({ tags }: { tags: readonly string[] }) {
  return (
    <ul aria-label="Contract facts" className="flex flex-wrap items-center gap-1">
      {tags.map((tag) => (
        <li key={tag}>
          <StatusBadge tone="neutral" compact className={DENSE_BADGE}>
            {tag}
          </StatusBadge>
        </li>
      ))}
    </ul>
  );
}

export interface FeasibilityTextProps {
  feasibility: Feasibility;
  trip: TripEstimate | null;
}

/** `19m 59s trip · 16m spare`; turns warning-coloured when the trip cannot make the deadline. */
export function FeasibilityText({ feasibility, trip }: FeasibilityTextProps) {
  return (
    <span
      className={cn(
        'font-mono text-label tabular-nums',
        feasibility.kind === 'late' ? 'text-warning' : 'text-muted-foreground'
      )}
    >
      {feasibilityLine(feasibility, trip)}
    </span>
  );
}
