import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import type { ContractListing, GameDispatch } from '@/engine/gameStateMachine.types';
import { type CelestialBody } from '@/lib/game';
import { type DrawerTabId } from '@/components/layout/Screen';
import { type ContractAlertEntry } from '@/components/layout/drawer/logFormat';
import type { HelpBarAlert } from '@/components/elements/HelpBar';
import type { NextStepProps } from '@/components/layout/NextStepModal';
import { type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import type { ContractCardView } from '@/lib/contractSort';
import type { DrawerState } from '@/components/layout/BottomDrawer';
import { type ProbesView } from '@/lib/probeView';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';
import type { MapSelectionControl } from '@/hooks/useMapSelection';
import type { MapSheetsControl } from '@/hooks/useMapSheets';
import type { ContractFocus } from '@/lib/contractFocus';
import type { SuggestedAction } from '@/app/suggestedAction';

/** Shell-owned help slot: the Next strip (undefined when hidden) and its Game-menu toggle. */
export interface HelpBarControl {
  nextStrip: NextStepProps | undefined;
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
  /** Which hacked bot's script editor is open in Comms ▸ Hacked Bots; lifted so a result screen can open one. */
  botEditor: BotEditorControl;
}

export interface BotEditorControl {
  /** The bot whose editor is open; null shows the list. */
  readonly botId: string | null;
  readonly onChange: (botId: string | null) => void;
  /** Opens the Hacked Bots tab fullscreen on this bot's editor. */
  readonly open: (botId: string) => void;
}

/** The element the map portals the hub's dock into, once the shell has drawn it. */
export interface DockSlotControl {
  readonly element: HTMLElement | null;
  /** Ref callback for the mount element. */
  readonly attach: (element: HTMLElement | null) => void;
}

export interface HubView {
  dispatch: GameDispatch;
  drawer: DrawerControl;
  contracts: ContractsView;
  probes: ProbesView;
  node: StarNode;
  bodies: readonly CelestialBody[];
  /** What the player picked on the map: tap selects, the selection sheet's button commits. Not game state. */
  mapSelection: MapSelectionControl;
  /** The wide layout: a click charts as well as selects, and the pick is a floating card. */
  desktop: boolean;
  /** Inspect-first sheet state over the map (folded phase sheet). */
  sheets: MapSheetsControl;
  /** The shell's dock mount where the map shows the hub's zoom-dependent actions. */
  dockSlot: DockSlotControl;
  summary: RouteSummary;
  onContinueRoute: () => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  onSaveCourse: () => void;
  /** Non-blocking hint from the last rejected route tap. */
  routeError: string | null;
  isCurrentSystemScanned: boolean;
  onScanSystem: () => void;
  /** The saved run has loaded and no welcome-back notice is up, so tutorial help may open. */
  tutorialReady: boolean;
  /** Desktop: the hub's highlighted step when nothing else is primary (the Next strip's action). */
  nextAction?: SuggestedAction;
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
  /** What the player picked on the map; the course can be charted from it while underway. */
  mapSelection: MapSelectionControl;
  desktop: boolean;
  /** The saved course, anchored at the destination while underway. */
  summary: RouteSummary;
  routeError: string | null;
  onEditModeNodeTap: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  onSaveCourse: () => void;
}
