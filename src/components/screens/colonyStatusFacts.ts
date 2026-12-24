import type { Fact } from '@/components/elements/FactList';
import type { ColonyStatusView } from '@/engine/colony.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatCredits, formatDuration } from '@/lib/game';

/** The Colony Status rows: a build's tier and progress, or an active colony's profit to date. */
export function colonyStatusFacts(status: ColonyStatusView): readonly Fact[] {
  switch (status.kind) {
    case 'none':
      return [];
    case 'establishing':
      return [
        { label: 'Status', value: 'Building', tone: 'caution' },
        { label: 'Profit share', value: `${status.tier}% so far`, emphasis: true },
        { label: 'Progress to next tier', value: `${formatWholeNumber(status.progressPct)}%` },
        {
          label: 'Next tier in',
          value:
            status.secondsToNext > 0 ? formatDuration(status.secondsToNext) : 'Ready to finish',
        },
      ];
    case 'active':
      return [
        { label: 'Status', value: 'Active', tone: 'success' },
        { label: 'Profit share', value: `${status.profitSharePct}%`, emphasis: true },
        {
          label: 'Total profit',
          value: `${formatCredits(status.totalProfitCr)} CR`,
          tone: 'success',
        },
        { label: 'Paying out', value: `${formatCredits(status.hourlyPayoutCr)} CR an hour` },
        { label: 'Active for', value: formatDuration(status.ageSeconds) },
      ];
  }
}
