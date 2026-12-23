import { lookup } from '@/lib/records';
import { useMemo, useState } from 'react';
import type { GameState } from '@/engine/gameStateMachine';
import type { ExpiredContractNotice, GameDispatch } from '@/engine/gameStateMachine.types';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { type DrawerTabId } from '@/components/layout/Screen';
import { formatContractExpiredEntries } from '@/components/layout/drawer/logFormat';
import type { HelpBarAlert } from '@/components/elements/HelpBar';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { boardDestinations, buildActiveTray, buildContractCards } from '@/app/contractBoardView';
import { tripTable } from '@/lib/contractTrip';
import {
  buildDeliveryItems,
  formatExpiredContractMessage,
  type SystemNameResolver,
} from '@/lib/contractView';
import { type ContractsView } from '@/app/shellTypes';
import { useContractFocus } from '@/hooks/useContractFocus';

/** Contract UI model: fog-filtered listings, delivery status, Log alerts and the help-slot warning. */
export function useContractsShell(
  state: GameState,
  dispatch: GameDispatch,
  getLogSnapshotSync: () => { entries: readonly LogEntryRecord[] },
  openDrawerTab: DrawerTabId | null
) {
  const nameOf: SystemNameResolver = (systemId) =>
    lookup(state.universeNodes, systemId)?.name ?? systemId;
  const activeCount = state.activeContracts.length;
  // Alerts the player has cleared from the Log (UI-only bookkeeping; the log itself is untouched).
  const [dismissedAlertIds, setDismissedAlertIds] = useState<readonly string[]>([]);
  const onDismissContractAlert = (alertId: string) =>
    setDismissedAlertIds((ids) => [...ids, alertId]);
  const contractAlerts = getLogSnapshotSync()
    .entries.flatMap((entry) =>
      formatContractExpiredEntries<ExpiredContractNotice>(entry, (notice) =>
        formatExpiredContractMessage(notice, nameOf, activeCount)
      )
    )
    .filter((alert) => !dismissedAlertIds.includes(alert.id));
  // Unread = alerts logged since the Log tab was last open (UI-only bookkeeping, set from
  // drawer events — never from an effect). While the Log tab is open nothing is unread.
  const [readAtMs, setReadAtMs] = useState(0);
  const logOpen = openDrawerTab === 'log';
  const unreadLogAlerts = logOpen
    ? 0
    : contractAlerts.filter((alert) => alert.timestamp > readAtMs).length;
  const markAlertsRead = () => {
    if (logOpen) setReadAtMs(Date.now());
  };

  const latest = state.recentExpiredContracts.at(-1);
  const latestFinancial = state.financialAlerts.at(-1);
  const helpAlert: HelpBarAlert | undefined = latest
    ? {
        message: formatExpiredContractMessage(latest, nameOf, activeCount),
        moreCount: state.recentExpiredContracts.length - 1,
        onDismiss: () =>
          dispatch({ type: 'DISMISS_EXPIRED_CONTRACT_NOTICE', payload: { contractId: latest.id } }),
      }
    : latestFinancial
      ? {
          message: latestFinancial.message,
          moreCount: state.financialAlerts.length - 1,
          onDismiss: () =>
            dispatch({ type: 'DISMISS_FINANCIAL_ALERT', payload: { alertId: latestFinancial.id } }),
        }
      : undefined;

  // Both memos read only these slices of state (`state` itself changes every tick), so they
  // depend on the slices and pass just those to the engine/lib functions.
  const {
    gamePhase,
    currentLocationId,
    currentEnergy,
    originalSeed,
    universeNodes,
    universeEdges,
    revealedNodeIds,
    scannedSystemIds,
    probeChartedEdgeIds,
    activeContracts,
  } = state;
  const listings = useMemo(
    () =>
      gamePhase === 'SPACEPORT_JOB_BOARD'
        ? getAvailableContractsForPort(
            {
              originalSeed,
              universeNodes,
              universeEdges,
              revealedNodeIds,
              scannedSystemIds,
              probeChartedEdgeIds,
              activeContracts,
            },
            currentLocationId
          )
        : [],
    [
      gamePhase,
      currentLocationId,
      originalSeed,
      universeNodes,
      universeEdges,
      revealedNodeIds,
      scannedSystemIds,
      probeChartedEdgeIds,
      activeContracts,
    ]
  );
  const destinationKey = boardDestinations(listings, state).join(',');
  const trips = useMemo(
    () =>
      tripTable(
        {
          universeNodes,
          universeEdges,
          revealedNodeIds,
          scannedSystemIds,
          probeChartedEdgeIds,
          currentLocationId,
          currentEnergy,
        },
        destinationKey ? destinationKey.split(',') : []
      ),
    [
      destinationKey,
      currentLocationId,
      currentEnergy,
      universeNodes,
      universeEdges,
      revealedNodeIds,
      scannedSystemIds,
      probeChartedEdgeIds,
    ]
  );
  const focus = useContractFocus(
    [...listings, ...activeContracts].map((contract) => contract.destinationSystemId)
  );
  const contracts: ContractsView = {
    nameOf,
    focus,
    cards: buildContractCards(state, listings, trips),
    tray: buildActiveTray(state, trips),
    deliveries: buildDeliveryItems(state),
    onAccept: (contract) => dispatch({ type: 'ACCEPT_CONTRACT', payload: { contract } }),
    onComplete: (contractId) => dispatch({ type: 'COMPLETE_CONTRACT', payload: { contractId } }),
  };
  return {
    contracts,
    contractAlerts,
    onDismissContractAlert,
    unreadLogAlerts,
    helpAlert,
    markAlertsRead,
  };
}
