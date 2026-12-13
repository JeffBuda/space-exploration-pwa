import { lookup } from '@/lib/records';
import type { OfflineResolution } from '@/engine/offlineProgression';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import type { AwayRow, AwaySection } from '@/components/screens/WelcomeBackModal';
import {
  buildDeliveryItems,
  contractOrderLabel,
  formatRoute,
  readyDeliveries,
  type SystemNameResolver,
} from '@/lib/contractView';
import { formatClock } from '@/lib/game';

function finishedRows(resolution: OfflineResolution, nameOf: SystemNameResolver): AwayRow[] {
  const { arrivedAt, mined, codexVictory } = resolution.summary;
  return [
    ...(arrivedAt ? [{ id: 'arrived', text: `Arrived at ${nameOf(arrivedAt)}` }] : []),
    ...(mined
      ? [
          {
            id: 'mined',
            text: `Mined ${mined.units.toLocaleString()} × ${mined.name}`,
            badge: mined.newlyDiscovered ? '★ New' : undefined,
          },
        ]
      : []),
    ...(codexVictory ? [{ id: 'victory', text: 'Codex complete: all 118 elements found' }] : []),
  ];
}

function waitingRows(resolution: OfflineResolution, nameOf: SystemNameResolver): AwayRow[] {
  const { state, summary } = resolution;
  const ready = readyDeliveries(buildDeliveryItems(state)).map(({ contract }): AwayRow => ({
    id: contract.id,
    text: `Deliver ${contractOrderLabel(contract)}`,
    detail: `Ready here · +${contract.bidCredits.toLocaleString()} CR`,
  }));
  const hop = state.activeHop;
  const warping: AwayRow[] =
    hop && summary.transitRemainingSeconds !== undefined
      ? [
          {
            id: 'warp',
            text: `Warp to ${nameOf(hop.toNodeId)}`,
            detail: `${formatClock(summary.transitRemainingSeconds)} left`,
          },
        ]
      : [];
  return [...ready, ...warping];
}

function lostRows(resolution: OfflineResolution, nameOf: SystemNameResolver): AwayRow[] {
  const { summary, state } = resolution;
  const expired = (summary.expiredContracts ?? []).map((notice) => ({
    id: `${notice.id}@${notice.expiredAtTick}`,
    text: `Contract expired: ${notice.title}`,
    detail: `${formatRoute(notice, nameOf)} · Deposit forfeited -${notice.depositCredits} CR · Payout missed ${notice.bidCredits} CR`,
  }));
  const maintenance =
    summary.maintenanceBilledCredits && summary.maintenanceBilledCredits > 0
      ? [
          {
            id: 'maintenance',
            text: `Maintenance billed: -${summary.maintenanceBilledCredits} CR`,
            detail: `${summary.hoursBilled ?? 0} hourly bill(s) while away`,
          },
        ]
      : [];
  const alerts = state.financialAlerts.map((alert) => ({
    id: alert.id,
    text: alert.kind.replace(/_/g, ' '),
    detail: alert.message,
  }));
  const bankruptcy = summary.bankruptcy
    ? [{ id: 'bankruptcy', text: 'Bankruptcy: the ship was repossessed while away' }]
    : [];
  return [...expired, ...maintenance, ...alerts, ...bankruptcy];
}

/** The four away-report sections, each present only when it has something to say. */
export function buildAwayReport(
  resolution: OfflineResolution,
  nameOf: SystemNameResolver
): AwaySection[] {
  const { energyRecharged } = resolution.summary;
  const sections: AwaySection[] = [
    { id: 'finished', title: 'Finished', rows: finishedRows(resolution, nameOf) },
    {
      id: 'gained',
      title: 'Gained',
      rows:
        energyRecharged > 0
          ? [{ id: 'energy', text: `+${energyRecharged.toLocaleString()} EN` }]
          : [],
    },
    { id: 'waiting', title: 'Waiting', rows: waitingRows(resolution, nameOf) },
    { id: 'lost', title: 'Lost', rows: lostRows(resolution, nameOf) },
  ];
  return sections.filter((section) => section.rows.length > 0);
}

export interface AwayCta {
  readonly label: string;
  readonly onPress: () => void;
}

/**
 * The sheet's next-move action, shown beside Resume: whatever the Next strip says to do, or the
 * victory screen when the Codex was completed while away. Null when Resume alone is enough.
 */
export function resolveAwayCta(
  resolution: OfflineResolution,
  strip: ObjectiveStripProps | undefined,
  acknowledge: () => void
): AwayCta | null {
  if (resolution.summary.codexVictory) return { label: 'See your victory', onPress: acknowledge };
  if (!strip) return null;
  return {
    label: strip.title,
    onPress: () => {
      acknowledge();
      strip.onPress?.();
    },
  };
}

export function systemNameResolver(resolution: OfflineResolution): SystemNameResolver {
  return (id) => lookup(resolution.state.universeNodes, id)?.name ?? id;
}
