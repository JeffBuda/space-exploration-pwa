import type { Fact } from '@/components/elements/FactList';
import type { ColonyEstablishingView, ColonyStatusView } from '@/engine/colony.types';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatCredits, formatCreditsPerHour, formatDuration } from '@/lib/game';

/** What a build pays an hour at the tier it has earned, and at the next one: the reason to keep going. */
export function colonyPayoutFacts(build: ColonyEstablishingView): readonly Fact[] {
  const now: Fact = {
    label: `Pays now at ${formatWholeNumber(build.tier)}%`,
    value: formatCreditsPerHour(build.hourlyPayoutCr),
  };
  if (build.nextTier === null || build.nextHourlyPayoutCr === null) return [now];
  return [
    now,
    {
      label: `Pays at ${formatWholeNumber(build.nextTier)}%`,
      value: formatCreditsPerHour(build.nextHourlyPayoutCr),
      tone: 'success',
      emphasis: true,
    },
  ];
}

/** The Colony Status rows: a build's tier and progress, or an active colony's profit to date. */
export function colonyStatusFacts(status: ColonyStatusView): readonly Fact[] {
  switch (status.kind) {
    case 'none':
      return [];
    case 'establishing':
      return [
        { label: 'Status', value: 'Building', tone: 'caution' },
        {
          label: 'Profit share',
          value: `${formatWholeNumber(status.tier)}% so far`,
          emphasis: true,
        },
        ...colonyPayoutFacts(status),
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
        {
          label: 'Profit share',
          value: `${formatWholeNumber(status.profitSharePct)}%`,
          emphasis: true,
        },
        {
          label: 'Total profit',
          value: `${formatCredits(status.totalProfitCr)} CR`,
          tone: 'success',
        },
        { label: 'Paying out', value: formatCreditsPerHour(status.hourlyPayoutCr) },
        { label: 'Active for', value: formatDuration(status.ageSeconds) },
      ];
  }
}
