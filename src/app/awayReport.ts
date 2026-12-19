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
import { ELEMENTS } from '@/lib/elements';
import { formatWholeNumber } from '@/lib/formatNumber';

function finishedRows(resolution: OfflineResolution, nameOf: SystemNameResolver): AwayRow[] {
  const { arrivedAt, mined, codexVictory } = resolution.summary;
  return [
    ...(arrivedAt ? [{ id: 'arrived', text: `Arrived at ${nameOf(arrivedAt)}` }] : []),
    ...(mined
      ? [
          {
            id: 'mined',
            text: `Mined ${formatWholeNumber(mined.units)} × ${mined.name}`,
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
    detail: `Ready here · +${formatWholeNumber(contract.bidCredits)} CR`,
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
    detail: `${formatRoute(notice, nameOf)} · Deposit forfeited -${formatWholeNumber(notice.depositCredits)} CR · Payout missed ${formatWholeNumber(notice.bidCredits)} CR`,
  }));
  const maintenance =
    summary.maintenanceBilledCredits && summary.maintenanceBilledCredits > 0
      ? [
          {
            id: 'maintenance',
            text: `Maintenance billed: -${formatWholeNumber(summary.maintenanceBilledCredits)} CR`,
            detail: `${formatWholeNumber(summary.hoursBilled ?? 0)} hourly bill(s) while away`,
          },
        ]
      : [];
  const loans =
    summary.loanPaidCredits && summary.loanPaidCredits > 0
      ? [
          {
            id: 'loans',
            text: `Loan payments deducted: -${formatWholeNumber(summary.loanPaidCredits)} CR`,
            detail: `Hourly bank-loan bills (with maintenance) while away`,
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
  return [...expired, ...maintenance, ...loans, ...alerts, ...bankruptcy];
}

/**
 * The always-present delta summary at the top of the away report: every
 * headline number that moved while away, even when a delta is zero, so the
 * player never has to guess whether a charge or an expiry was simply omitted.
 */
function summaryRows(resolution: OfflineResolution): AwayRow[] {
  const { state, summary } = resolution;
  const expired = summary.expiredContracts ?? [];
  const depositsForfeited = expired.reduce((sum, notice) => sum + notice.depositCredits, 0);
  const maintenance = summary.maintenanceBilledCredits ?? 0;
  const loanPaid = summary.loanPaidCredits ?? 0;
  const totalExpense = maintenance + loanPaid + depositsForfeited;
  const discovered = state.discoveredElementIds.length;
  const total = ELEMENTS.length;
  const expenseDetail = [
    `Maintenance -${formatWholeNumber(maintenance)} CR`,
    ...(loanPaid > 0 ? [`Loan payments -${formatWholeNumber(loanPaid)} CR`] : []),
    ...(depositsForfeited > 0
      ? [`Deposits forfeited -${formatWholeNumber(depositsForfeited)} CR`]
      : []),
    `Balance ${formatWholeNumber(state.credits)} CR`,
  ].join(' · ');
  return [
    {
      id: 'summary-energy',
      text: `Energy +${formatWholeNumber(summary.energyRecharged)} EN`,
      detail: `Now ${formatWholeNumber(state.currentEnergy)} / ${formatWholeNumber(state.maxEnergy)} EN`,
    },
    {
      id: 'summary-credits',
      text: totalExpense > 0 ? `Expenses -${formatWholeNumber(totalExpense)} CR` : 'Expenses 0 CR',
      detail: expenseDetail,
    },
    {
      id: 'summary-codex',
      text: `Codex ${formatWholeNumber(discovered)} / ${formatWholeNumber(total)} discovered`,
      detail: `${formatWholeNumber(total - discovered)} elements remaining to find`,
    },
    {
      id: 'summary-contracts',
      text:
        expired.length > 0
          ? `${formatWholeNumber(expired.length)} ${expired.length === 1 ? 'contract' : 'contracts'} expired`
          : 'No contracts expired',
      detail: `${formatWholeNumber(state.activeContracts.length)} active ${state.activeContracts.length === 1 ? 'contract' : 'contracts'} held`,
    },
    ...colonyRows(resolution),
  ];
}

/** Profit-share income from mining colonies while away; absent when none was earned. */
function colonyRows(resolution: OfflineResolution): AwayRow[] {
  const income = resolution.summary.colonyIncomeCredits ?? 0;
  if (income <= 0) return [];
  const colonies = resolution.state.colonies.length;
  return [
    {
      id: 'summary-colonies',
      text: `Colony income +${formatWholeNumber(income)} CR`,
      detail: `Profit share from ${formatWholeNumber(colonies)} mining ${colonies === 1 ? 'colony' : 'colonies'}`,
    },
  ];
}

/** The away-report sections: the always-present delta summary, then detail only when relevant. */
export function buildAwayReport(
  resolution: OfflineResolution,
  nameOf: SystemNameResolver
): AwaySection[] {
  const sections: AwaySection[] = [
    { id: 'summary', title: 'While you were away', rows: summaryRows(resolution) },
    { id: 'finished', title: 'Finished', rows: finishedRows(resolution, nameOf) },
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
