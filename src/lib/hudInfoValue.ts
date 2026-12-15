import type { HudInfoId } from '@/lib/hudInfo';
import type { HudStats } from '@/lib/hudStats';
import { formatDuration } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { formatHudNumber } from '@/lib/hudFormat';
import { formatHudEnergy } from '@/lib/hudTitle';

export interface HudInfoValueArgs {
  readonly credits: number;
  readonly energy: number;
  readonly stats?: HudStats;
}

type HudInfoValueBuilder = (args: HudInfoValueArgs) => string;

function energyValue({ energy, stats }: HudInfoValueArgs): string {
  const amount = formatHudNumber(formatHudEnergy(energy));
  if (!stats) return `${amount} EN`;
  const refill =
    stats.timeToFullSeconds > 0
      ? ` · ${formatDuration(Math.ceil(stats.timeToFullSeconds / 60) * 60)} to full`
      : '';
  return `${amount}/${formatHudNumber(stats.maxEnergy)} EN${refill}`;
}

function synopsisValue({ stats }: HudInfoValueArgs): string {
  const s = stats?.routeSynopsis;
  if (!s) return '';
  const stops = s.stops === 1 ? '1 stop' : `${s.stops} stops`;
  return `${s.fromName} · ${stops} to ${s.destinationName}`;
}

function maintenanceValue({ stats }: HudInfoValueArgs): string {
  const m = stats?.maintenance;
  if (!m || m.pendingCredits < 1) return 'No pending maintenance';
  return `Maint ${formatWholeNumber(m.pendingCredits)} CR pending · next bill in ${formatDuration(m.secondsUntilBill)}`;
}

const BUILDERS: Readonly<Record<HudInfoId, HudInfoValueBuilder>> = {
  credits: ({ credits }) => `${formatHudNumber(credits)} CR`,
  energy: energyValue,
  routeLeg: ({ stats }) =>
    stats?.routeLeg ? `Leg ${stats.routeLeg.current}/${stats.routeLeg.total}` : '',
  routeSynopsis: synopsisValue,
  mining: ({ stats }) =>
    stats?.mining
      ? `${stats.mining.symbol} (${stats.mining.name}) · ${stats.mining.percent}% of cycle`
      : '',
  codex: ({ stats }) =>
    stats?.codex
      ? `${formatWholeNumber(stats.codex.discovered)}/${formatWholeNumber(stats.codex.total)} discovered · ${formatWholeNumber(stats.codex.total - stats.codex.discovered)} remaining`
      : '',
  contracts: ({ stats }) => {
    const count = stats?.contractCount ?? 0;
    return `${count} active ${count === 1 ? 'job' : 'jobs'}`;
  },
  reconProbes: ({ stats }) => `${stats?.probes?.recon ?? 0} Recon Probes on board`,
  surveyProbes: ({ stats }) => `${stats?.probes?.survey ?? 0} Survey Probes on board`,
  maintenance: maintenanceValue,
};

/** The live value string shown at the top of a pill's popover. */
export function hudInfoValue(id: HudInfoId, args: HudInfoValueArgs): string {
  return BUILDERS[id](args);
}
