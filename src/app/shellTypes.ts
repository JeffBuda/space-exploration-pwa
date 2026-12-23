import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import type { ContractListing, GameDispatch } from '@/engine/gameStateMachine.types';
import { type CelestialBody } from '@/lib/game';
import { type DrawerTabId } from '@/components/layout/Screen';
import { type ContractAlertEntry } from '@/components/layout/drawer/logFormat';
import type { HelpBarAlert } from '@/components/elements/HelpBar';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import { type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import type { ContractCardView } from '@/lib/contractSort';
import type { DrawerState } from '@/components/layout/BottomDrawer';
import { type ProbesView } from '@/lib/probeView';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';
import type { MapSheetsControl } from '@/hooks/useMapSheets';
import type { ContractFocus } from '@/lib/contractFocus';

/** Shell-owned help slot: the Next strip (undefined when hidden) and its Game-menu toggle. */
export interface HelpBarControl {
  nextStrip: ObjectiveStripProps | undefined;
  visible: boolean;
  onToggle: () => void;
  /** Expired-contract warning that takes over the help slot until dismissed. */
  alert?: HelpBarAlert;
}

/** Everything the contract UI reads, resolved once per render from engine state. */
export interface ContractsView {
  nameOf: SystemNameResolver;
  /** Which contract's shortest path the map highlights; the cards toggle it. */
  focus: ContractFocus;
  /** Fog-of-war filtered listings at this port (engine `getAvailableContractsForPort`), as decision cards. */
  cards: readonly ContractCardView[];
  /** Accepted contracts with trip, feasibility and status, for the Job Board tray. */
  tray: readonly DeliveryItem[];
  deliveries: readonly DeliveryItem[];
  onAccept: (listing: ContractListing) => void;
  onComplete: (contractId: string) => void;
}

/** Shell-owned drawer state, so docks can open the drawer. */
export interface DrawerControl {
  helpBar: HelpBarControl;
  state: DrawerState;
  activeTab: DrawerTabId;
  onStateChange: (state: DrawerState) => void;
  onActiveTabChange: (tab: DrawerTabId) => void;
  /** Bring the Star Map to the front: close the drawer and fold the phase sheet away. */
  showMap: () => void;
  /** High-priority CONTRACT_EXPIRED Log entries and how many are still unread. */
  contractAlerts: ContractAlertEntry[];
  onDismissContractAlert: (alertId: string) => void;
  unreadLogAlerts: number;
  /** Co-Pilot chat session (ephemeral; lifted here so it survives tab switches). */
  chat: ChatTabProps;
}

export interface HubView {
  dispatch: GameDispatch;
  drawer: DrawerControl;
  contracts: ContractsView;
  probes: ProbesView;
  node: StarNode;
  bodies: readonly CelestialBody[];
  /** Hub-only preview selection (tap a body for details; Go to … commits). Not game state. */
  hubBodyId: string | null;
  onHubBodySelect: (bodyId: string | null) => void;
  /** Inspect-first sheets over the map (folded phase sheet, ship's system sheet). */
  sheets: MapSheetsControl;
  /** Opens the ship's system sheet; the game phase does not change. */
  onInspectSystem: () => void;
  /** Opens the ship's system sheet on one body; the game phase does not change. */
  onInspectBody: (bodyId: string) => void;
  summary: RouteSummary;
  onContinueRoute: () => void;
  onEditModeNodeTap: (nodeId: string) => void;
  /** Plots the route to a Codex pick and opens the map, like the Next strip. */
  onGoToDestination: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  onSaveCourse: () => void;
  /** Non-blocking hint from the last rejected route tap. */
  routeError: string | null;
  isCurrentSystemScanned: boolean;
  onScanSystem: () => void;
  /** The saved run has loaded and no welcome-back notice is up, so tutorial help may open. */
  tutorialReady: boolean;
}

export interface TransitView {
  dispatch: GameDispatch;
  drawer: DrawerControl;
  contracts: ContractsView;
  probes: ProbesView;
  destinationHasSpaceport: boolean;
  /** Wall-clock time of this render, for display-only arrival clocks. */
  nowMs: number;
  /** The saved run has loaded and no welcome-back notice is up, so tutorial help may open. */
  tutorialReady: boolean;
  /** The saved course, anchored at the destination while underway. */
  summary: RouteSummary;
  routeError: string | null;
  onEditModeNodeTap: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  onSaveCourse: () => void;
}
