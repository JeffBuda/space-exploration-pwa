import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { formatDuration } from '@/lib/game';
interface ColonyEstablishPanelProps {
  tier: number;
  progressPct: number;
  secondsToNext: number;
  onAccelerate: (comboTier: number) => void;
  onFinish: () => void;
}

/** The establishment count-up mini-game: tier, progress bar, tap acceleration, finish. */
export function ColonyEstablishPanel({
  tier,
  progressPct,
  secondsToNext,
  onAccelerate,
  onFinish,
}: ColonyEstablishPanelProps) {
  const canFinish = tier >= COLONY_CONSTANTS.MIN_SHARE_PCT;
  return (
    <div className="w-full space-y-2 rounded-lg border border-border bg-background/20 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">Profit share</span>
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {tier}%
        </StatusBadge>
      </div>
      <ProgressMeter
        label="To next tier"
        value={progressPct}
        ariaLabel={`Establishment progress: ${tier} percent`}
        showValue
      />
      <p className="text-xs text-muted-foreground">
        {secondsToNext > 0
          ? `${formatDuration(secondsToNext)} to the next tier`
          : 'Establishment complete — finish to lock in'}
      </p>
      <div className="space-y-1">
        <CadenceClickerButton
          label="Tap to accelerate"
          onTap={(_skip, comboTier) => onAccelerate(comboTier)}
          disabled={tier >= COLONY_CONSTANTS.MAX_SHARE_PCT}
          tall={false}
        />
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onFinish}
          disabled={!canFinish}
        >
          Finish Colony
        </ActionButton>
      </div>
      <p className="text-xs text-muted-foreground">
        Taking off forfeits partial progress toward the next tier; completed tiers are kept.
      </p>
    </div>
  );
}

/** The dock's Establish Colony action, shown on a scanned body that can take a colony. */
export function EstablishColonyButton({ onEstablish }: { onEstablish: () => void }) {
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] w-full min-w-[44px]"
      onClick={onEstablish}
    >
      Establish Colony
    </ActionButton>
  );
}
