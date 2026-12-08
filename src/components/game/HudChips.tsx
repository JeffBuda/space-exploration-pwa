import {
  Atom,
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

export function EnergyChip({ energy }: { energy: number }) {
  const whole = formatHudEnergy(energy);
  return (
    <HudChip
      tip={HUD_TIPS.energy}
      icon={<Zap />}
      data-testid="hud-energy"
      aria-label={`${formatHudNumber(whole)} energy`}
    >
      {formatHudNumber(whole)} EN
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

/** Recon and Survey probes on board: one subtle icon + count pill per tier. */
function ProbeChips({ probes }: { probes: NonNullable<HudStats['probes']> }) {
  return (
    <>
      <HudChip
        tip={HUD_TIPS.reconProbes}
        icon={<Satellite />}
        data-testid="hud-recon-probes"
        aria-label={`${probes.recon} Recon Probes owned`}
      >
        {probes.recon}
      </HudChip>
      <HudChip
        tip={HUD_TIPS.surveyProbes}
        icon={<Radar />}
        data-testid="hud-survey-probes"
        aria-label={`${probes.survey} Survey Probes owned`}
      >
        {probes.survey}
      </HudChip>
    </>
  );
}

/** Mining, codex, contracts held, distinct cargo elements and probes on board. */
export function HudStatChips({ stats }: { stats: HudStats }) {
  const { contractCount, cargoElementCount } = stats;
  return (
    <div className="flex items-center justify-end gap-1 xl:order-4">
      {stats.mining ? <MiningChip mining={stats.mining} /> : null}
      {stats.codex ? <CodexChip codex={stats.codex} /> : null}
      <HudChip
        tip={HUD_TIPS.contracts}
        icon={<ClipboardList />}
        aria-label={`${contractCount} active contracts`}
      >
        {contractCount}
      </HudChip>
      <HudChip
        tip={HUD_TIPS.cargo}
        icon={<Atom />}
        aria-label={`${cargoElementCount} distinct elements in cargo`}
      >
        {cargoElementCount}
      </HudChip>
      {stats.probes ? <ProbeChips probes={stats.probes} /> : null}
    </div>
  );
}
