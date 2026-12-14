import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatEnergyNeeded } from '@/lib/hudFormat';
import type { WhereNextView } from '@/lib/codexView';

export interface WhereNextCardProps {
  picks: readonly WhereNextView[];
  /** Plots the route to the pick and opens the map, like the Next strip. */
  onGo: (nodeId: string) => void;
}

function PickRow({ pick, onGo }: { pick: WhereNextView; onGo: (nodeId: string) => void }) {
  const symbols = pick.newSymbols.length > 0 ? `★ ${pick.newSymbols.join(' · ')}` : 'Nothing new';
  return (
    <li className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-semibold text-foreground">{pick.name}</p>
        <p className="truncate font-mono text-label text-muted-foreground">
          {symbols} · {formatEnergyNeeded(pick.energyCost)} EN
        </p>
        <StatusBadge compact tone={pick.safety.tone}>
          {pick.safety.label}
        </StatusBadge>
      </div>
      <ActionButton
        variant="default"
        aria-label={`Go to ${pick.name}`}
        onClick={() => onGo(pick.nodeId)}
      >
        Go
      </ActionButton>
    </li>
  );
}

/** "Where next?": the advisor's best destinations for new elements, with a Go button each. */
export function WhereNextCard({ picks, onGo }: WhereNextCardProps) {
  if (picks.length === 0) return null;
  return (
    <section aria-label="Where next?" className="space-y-2">
      <h3 className="text-xs font-semibold text-secondary-foreground">Where next?</h3>
      <ul className="space-y-1.5">
        {picks.map((pick) => (
          <PickRow key={pick.nodeId} pick={pick} onGo={onGo} />
        ))}
      </ul>
    </section>
  );
}
