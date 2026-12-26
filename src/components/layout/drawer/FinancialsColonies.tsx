import { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FactList } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { FinancialsColony } from '@/lib/financialsView';
import { formatCredits, formatCreditsPerHour } from '@/lib/game';

function ColonyRow({ colony }: { colony: FinancialsColony }) {
  return (
    <li className="space-y-1 rounded-lg border border-border/50 bg-background/20 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-foreground">{colony.bodyName}</span>
        <StatusBadge tone="success" compact>
          {formatWholeNumber(colony.profitSharePct)}% share
        </StatusBadge>
      </div>
      <FactList
        facts={[
          { label: 'Paying out', value: formatCreditsPerHour(colony.hourlyPayoutCr) },
          {
            label: 'Total profit',
            value: `${formatCredits(colony.totalProfitCr)} CR`,
            tone: 'success',
          },
        ]}
      />
    </li>
  );
}

/** The established mining colonies, folded away until the player opens them. Nothing renders without one. */
export function FinancialsColonies({ colonies }: { colonies: readonly FinancialsColony[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (colonies.length === 0) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <section aria-label="Mining colonies" className="space-y-1.5">
      <ActionButton
        variant="outline"
        className="w-full justify-between lg:max-w-none"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        <span>Mining colonies ({formatWholeNumber(colonies.length)})</span>
        <Chevron aria-hidden className="size-4" />
      </ActionButton>
      {open ? (
        <ul id={listId} aria-label="Established colonies" className="space-y-2">
          {colonies.map((colony) => (
            <ColonyRow key={colony.bodyId} colony={colony} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
