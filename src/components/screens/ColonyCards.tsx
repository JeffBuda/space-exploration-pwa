import { Info, Pickaxe } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { MenuRow } from '@/components/elements/MenuRow';
import type { ColonyStatusView } from '@/engine/colony.types';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatCredits, formatCreditsPerHour } from '@/lib/game';

/**
 * The info button that opens the colony guide. Its touch target is the full 44px but it takes no
 * row height of its own: the negative margins let a one-line header keep its height.
 */
export function ColonyGuideButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton
      variant="ghost"
      iconOnly
      className="-my-2 shrink-0"
      aria-label="How mining colonies work"
      onClick={onClick}
    >
      <Info aria-hidden="true" className="h-4 w-4" />
    </ActionButton>
  );
}

/**
 * The offer to build a colony on a body that has none: what it is and costs, the guide, and one
 * button, which is secondary because the dock holds the screen's primary.
 */
export function ColonyOfferCard({
  onEstablish,
  onShowGuide,
}: {
  onEstablish: () => void;
  onShowGuide: () => void;
}) {
  return (
    <section
      aria-label="Mining colony"
      className="flex w-full items-center gap-3 rounded-lg border border-border bg-background/20 p-3"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p className="text-body font-semibold text-foreground">Mining colony</p>
          <ColonyGuideButton onClick={onShowGuide} />
        </div>
        <p className="text-label text-muted-foreground">
          Hourly Credits toward your Codex. {formatWholeNumber(COLONY_CONSTANTS.ESTABLISH_COST_CR)}{' '}
          CR upfront.
        </p>
      </div>
      <ActionButton variant="secondary" className="shrink-0" onClick={onEstablish}>
        Establish Colony
      </ActionButton>
    </section>
  );
}

type ActiveColonyStatus = Extract<ColonyStatusView, { readonly kind: 'active' }>;

/** A running colony in one tappable row; the row opens Colony Status. */
export function ColonyActiveRow({
  status,
  onShowStatus,
}: {
  status: ActiveColonyStatus;
  onShowStatus: () => void;
}) {
  const summary = [
    `${formatWholeNumber(status.profitSharePct)}% share`,
    formatCreditsPerHour(status.hourlyPayoutCr),
    `${formatCredits(status.totalProfitCr)} CR earned`,
  ].join(' · ');
  return (
    <MenuRow
      icon={<Pickaxe />}
      title="Colony Status"
      subtitle={summary}
      onClick={onShowStatus}
      className="w-full rounded-lg border border-success-border bg-success-bg lg:max-w-none"
    />
  );
}
