import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { FactList } from '@/components/elements/FactList';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { ColonyEstablishingView } from '@/engine/colony.types';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatDuration } from '@/lib/game';
import { colonyPayoutFacts } from './colonyStatusFacts';

interface ColonyEstablishPanelProps {
  build: ColonyEstablishingView;
  onAccelerate: (comboTier: number) => void;
}

function nextTierLine(build: ColonyEstablishingView): string {
  return build.secondsToNext > 0
    ? `${formatDuration(build.secondsToNext)} to the next tier`
    : 'Top tier reached';
}

function finishHint(build: ColonyEstablishingView): string {
  const finish = build.finishable
    ? 'Finish it from Colony Status to lock in your share.'
    : `Earn ${formatWholeNumber(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT)}% to finish from Colony Status.`;
  return `${finish} Taking off forfeits partial progress toward the next tier; completed tiers are kept.`;
}

/** The establishment count-up: tier, progress, what each tier pays an hour, and tap acceleration. */
export function ColonyEstablishPanel({ build, onAccelerate }: ColonyEstablishPanelProps) {
  return (
    <div className="w-full space-y-2 rounded-lg border border-border bg-background/20 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">Profit share</span>
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {formatWholeNumber(build.tier)}%
        </StatusBadge>
      </div>
      <ProgressMeter
        label="To next tier"
        value={build.progressPct}
        ariaLabel={`Establishment progress: ${formatWholeNumber(build.tier)} percent`}
        showValue
      />
      <p className="text-xs text-muted-foreground">{nextTierLine(build)}</p>
      <FactList facts={colonyPayoutFacts(build)} ariaLabel="Colony payout per hour" />
      <CadenceClickerButton
        label="Tap to accelerate"
        onTap={(_skip, comboTier) => onAccelerate(comboTier)}
        disabled={build.nextTier === null}
        tall={false}
      />
      <p className="text-xs text-muted-foreground">{finishHint(build)}</p>
    </div>
  );
}
