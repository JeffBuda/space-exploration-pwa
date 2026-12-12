import {
  ClipboardList,
  Coins,
  LayoutGrid,
  Pickaxe,
  Radar,
  Route,
  Satellite,
  Zap,
} from 'lucide-react';
import { StatusBadge, type StatusBadgeProps } from '@/components/elements/StatusBadge';
import { Tooltip } from '@/components/elements/Tooltip';
import { HUD_TIPS } from '@/lib/hudTooltips';
import { formatDuration } from '@/lib/game';
import { formatHudNumber } from '@/lib/hudFormat';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { HudStats } from '@/lib/hudStats';
import { cn } from '@/lib/utils';

const STAT_CHIP_CLASS = 'h-6 shrink-0 gap-1 px-1.5 xl:h-5';

interface HudChipProps extends StatusBadgeProps {
  /** Desktop hover/focus explanation of what the value is. */
  tip: string;
}

/** One de-emphasised HUD readout: a compact badge with a desktop tooltip. */
function HudChip({ tip, tone = 'neutral', className, ...props }: HudChipProps) {
  return (
    <Tooltip content={tip}>
      <StatusBadge
        tone={tone}
        compact
        tabIndex={0}
        className={cn(STAT_CHIP_CLASS, className)}
        {...props}
      />
    </Tooltip>
  );
}

export function CreditsChip({ credits }: { credits: number }) {
  return (
    <HudChip
      tip={HUD_TIPS.credits}
      icon={<Coins />}
      data-testid="hud-credits"
      aria-label={`${formatHudNumber(credits)} credits`}
    >
      {formatHudNumber(credits)} CR
    </HudChip>
  );
}

/** Refill time in whole minutes (rounded up) so the HUD does not tick every second. */
function formatRefill(seconds: number): string {
  return formatDuration(Math.ceil(seconds / 60) * 60);
}

interface EnergyChipProps {
  energy: number;
  /** Capacity and refill time; omitted, the chip shows the bare amount. */
  maxEnergy?: number;
  timeToFullSeconds?: number;
}

/** "58/100 · 42m to full" (the timer disappears once the tank is full). */
export function EnergyChip({ energy, maxEnergy, timeToFullSeconds = 0 }: EnergyChipProps) {
  const whole = formatHudEnergy(energy);
  const amount = formatHudNumber(whole);
  const refill = timeToFullSeconds > 0 ? formatRefill(timeToFullSeconds) : null;
  const label =
    maxEnergy === undefined ? `${amount} EN` : `${amount}/${formatHudNumber(maxEnergy)}`;
  return (
    <HudChip
      tip={HUD_TIPS.energy}
      icon={<Zap />}
      data-testid="hud-energy"
      aria-label={`${amount} energy${refill ? `, full in ${refill}` : ''}`}
    >
      {label}
      {refill ? ` · ${refill} to full` : ''}
    </HudChip>
  );
}

export function RouteLegChip({ leg }: { leg: NonNullable<HudStats['routeLeg']> }) {
  return (
    <HudChip
      tip={HUD_TIPS.routeLeg}
      icon={<Route />}
      aria-label={`Route leg ${leg.current} of ${leg.total}`}
    >
      Leg {leg.current}/{leg.total}
    </HudChip>
  );
}

function MiningChip({ mining }: { mining: NonNullable<HudStats['mining']> }) {
  return (
    <HudChip
      tone="caution"
      className="hidden sm:inline-flex"
      tip={HUD_TIPS.mining}
      icon={<Pickaxe />}
      aria-label={`Mining ${mining.name}, ${mining.percent}% done`}
    >
      {mining.symbol} {mining.percent}%
    </HudChip>
  );
}

function CodexChip({ codex }: { codex: NonNullable<HudStats['codex']> }) {
  return (
    <HudChip
      tip={HUD_TIPS.codex}
      icon={<LayoutGrid />}
      aria-label={`${codex.discovered} of ${codex.total} elements discovered`}
    >
      {codex.discovered}/{codex.total}
    </HudChip>
  );
}

/** Recon and Survey probes on board: a labelled pill per tier that has any. */
function ProbeChips({ probes }: { probes: NonNullable<HudStats['probes']> }) {
  return (
    <>
      {probes.recon > 0 ? (
        <HudChip
          tip={HUD_TIPS.reconProbes}
          icon={<Satellite />}
          data-testid="hud-recon-probes"
          aria-label={`${probes.recon} Recon Probes owned`}
        >
          {probes.recon} recon
        </HudChip>
      ) : null}
      {probes.survey > 0 ? (
        <HudChip
          tip={HUD_TIPS.surveyProbes}
          icon={<Radar />}
          data-testid="hud-survey-probes"
          aria-label={`${probes.survey} Survey Probes owned`}
        >
          {probes.survey} survey
        </HudChip>
      ) : null}
    </>
  );
}

/**
 * Mining, codex, contracts held and probes on board; empty counters stay hidden.
 * The row never wraps: when counters outgrow the phone width it scrolls
 * horizontally inside its own box (like the tab bar) instead of clipping the
 * earliest chips. `ml-auto` keeps the group right-aligned while it fits and
 * collapses to 0 when it overflows, so the start of the row stays scrollable.
 */
export function HudStatChips({ stats }: { stats: HudStats }) {
  const { contractCount } = stats;
  return (
    <div className="min-w-0 overflow-x-auto xl:order-4">
      <div className="ml-auto flex w-max items-center gap-1 xl:order-4">
        {stats.mining ? <MiningChip mining={stats.mining} /> : null}
        {stats.codex ? <CodexChip codex={stats.codex} /> : null}
        {contractCount > 0 ? (
          <HudChip
            tip={HUD_TIPS.contracts}
            icon={<ClipboardList />}
            aria-label={`${contractCount} active contracts`}
          >
            {contractCount} {contractCount === 1 ? 'job' : 'jobs'}
          </HudChip>
        ) : null}
        {stats.probes ? <ProbeChips probes={stats.probes} /> : null}
      </div>
    </div>
  );
}
