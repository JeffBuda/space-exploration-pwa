import { ChevronRight } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatTiles } from '@/components/elements/StatTiles';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { ColonyEstablishingView } from '@/engine/colony.types';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatDuration } from '@/lib/game';
import { ColonyGuideButton } from './ColonyCards';
import { colonyPayoutFacts } from './colonyStatusFacts';

interface ColonyEstablishPanelProps {
  build: ColonyEstablishingView;
  /** Opens Colony Status, where the build is finished. */
  onShowStatus: () => void;
  /** Opens the guide to how colonies, their tiers and their proceeds work. */
  onShowGuide: () => void;
}

function finishHint(build: ColonyEstablishingView): string {
  if (build.finishable) {
    return `Leaving orbit locks in ${formatWholeNumber(build.tier)}%; progress toward the next tier is lost.`;
  }
  const min = formatWholeNumber(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT);
  return `Stay in orbit to earn ${min}%. Leave before then and the build is lost.`;
}

function BuildProgress({ build }: { build: ColonyEstablishingView }) {
  if (build.nextTier === null) {
    return <ProgressMeter label="Top tier reached" value={100} ariaLabel="Top tier reached" />;
  }
  const tierLabel = `${formatWholeNumber(build.nextTier)}%`;
  return (
    <ProgressMeter
      label={`Next tier: ${tierLabel}`}
      valueLabel={formatDuration(build.secondsToNext)}
      value={build.progressPct}
      ariaLabel={`Progress to the ${tierLabel} tier: ${formatWholeNumber(build.progressPct)} percent`}
    />
  );
}

function BuildHeader({
  tier,
  onShowStatus,
  onShowGuide,
}: {
  tier: number;
  onShowStatus: () => void;
  onShowGuide: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-body font-semibold text-foreground">Profit share</span>
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {formatWholeNumber(tier)}%
        </StatusBadge>
        <ColonyGuideButton onClick={onShowGuide} />
      </div>
      <ActionButton
        variant="ghost"
        className="-mr-2 gap-1 px-2"
        aria-label="Colony Status"
        onClick={onShowStatus}
      >
        Status
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

/**
 * The establishment count-up: the tier held, the time to the next one, and what each pays an hour.
 * Tapping to accelerate lives in the orbit dock so it stays under the thumb.
 */
export function ColonyEstablishPanel({
  build,
  onShowStatus,
  onShowGuide,
}: ColonyEstablishPanelProps) {
  return (
    <section
      aria-label="Colony build"
      className="w-full space-y-1.5 rounded-lg border border-border bg-background/20 px-3 pt-0.5 pb-2.5"
    >
      <BuildHeader tier={build.tier} onShowStatus={onShowStatus} onShowGuide={onShowGuide} />
      <BuildProgress build={build} />
      <StatTiles facts={colonyPayoutFacts(build)} ariaLabel="Colony payout per hour" />
      <p className="text-label leading-snug text-muted-foreground">{finishHint(build)}</p>
    </section>
  );
}
