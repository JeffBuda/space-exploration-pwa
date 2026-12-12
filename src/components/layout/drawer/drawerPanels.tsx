import { noop } from '@/lib/noop';
import { NavTab } from './NavTab';
import { CargoTab } from './CargoTab';
import { ChatTab, type ChatTabProps } from './ChatTab';
import type { GameTabProps } from './GameTab';
import { LazyGameTab } from './LazyHudMenuPanels';
import { LogTab } from './LogTab';
import { LazyDebugTab } from './LazyHudMenuPanels';
import type { MinigameDebugProps } from '@/lib/minigameDebug.types';
import { AchievementsTab } from './AchievementsTab';
import type { DrawerTabId } from '@/lib/featureFlags';
import type { AchievementsViewModel } from '@/lib/achievements';
import type {
  ActiveTransitVisual,
  StarNode,
  RouteEdge,
  CargoSlot,
  RouteSummary,
} from '@/engine/mapTypes';
import { type LogEntry as FormattedLogEntry, type RuntimeError } from '@/lib/logStorage';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { type ContractAlertEntry, type LogEntry } from './logFormat';
import type { ProbeLaunchView, ProbeMarkerView } from '@/lib/probeView';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { LaneIntelView } from '@/lib/mapLens';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import type { RouteSheetView } from '@/lib/routeSheetView';

export interface BottomDrawerTabData {
  /** Nav tab: map nodes/edges for RouteTab */
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  /** Where the saved course starts: the current destination while underway, else the system. */
  routeAnchorId?: string;
  activeRoute?: string[];
  currentEnergy?: number;
  maxEnergy?: number;
  /** Computed anchored route summary (energy cost, affordability, legs). */
  summary?: RouteSummary;
  /** Transient route error from the last map tap (displayed in the Nav tab). */
  routeError?: string | null;
  /** Cargo tab */
  cargoHold?: CargoSlot[];
  /** Cargo tab: active contracts (passengers are never in `cargoHold`). */
  contracts?: readonly DeliveryItem[];
  /** Resolves system ids to names for contract routes. */
  systemNameOf?: SystemNameResolver;
  /** Goals tab: atomic numbers discovered so far (live from gameReducer), for the Periodic Table grid. */
  discoveredElementIds?: readonly number[];
  /** Goals tab: undiscovered atomic numbers a revealed system hints at (from the app layer). */
  hintedElementIds?: readonly number[];
  /** Goals tab: the cheapest hinting system per hinted element. */
  hintSources?: Readonly<Record<number, CodexHint>>;
  /** Goals tab: the advisor's picks and the shell's Go handler. */
  whereNext?: readonly WhereNextView[];
  onGoToDestination?: (nodeId: string) => void;
  /** StarBot tab: session history, pending proposal and handlers (lifted to the shell). */
  chat?: ChatTabProps;
  /** Log tab - formatted entries for display */
  logEntries?: LogEntry[];
  /** Log tab - high-priority contract alerts (newest last). */
  contractAlerts?: ContractAlertEntry[];
  /** Log tab - dismiss one contract alert from the Log (UI-only). */
  onDismissContractAlert?: (alertId: string) => void;
  /** Unread contract alerts: badge on the Log tab trigger until the tab is opened. */
  unreadLogAlerts?: number;
  /** Game tab: Export / Import Save, New Run, guides. */
  game?: GameTabProps;
  /** Debug tab: synchronous log snapshot + Copy Logs / Copy Error api. */
  debug?: {
    getLogSnapshotSync: () => {
      entries: readonly FormattedLogEntry[];
      errors: readonly RuntimeError[];
      initialSnapshot: unknown;
    };
    copyLogs: () => void;
    copyError: () => void;
  };
  /** Debug tab: in-memory 'Show WIP Features' toggle state. Never persisted. */
  showWipFeatures?: boolean;
  /** Debug tab: handler for toggling 'Show WIP Features'. */
  onToggleShowWipFeatures?: () => void;
  /** Goals tab: pre-computed achievements view model (built in App from the game state). */
  achievementsViewModel?: AchievementsViewModel;
  /** Debug tab: whether the screen help bar is visible (default true). */
  showHelpBar?: boolean;
  /** Debug tab: handler for toggling 'Show Next Step'. */
  onToggleShowHelpBar?: () => void;
  /** Debug tab: current credits value. */
  credits?: number;
  /** Debug tab: handler for setting credits. */
  onSetCredits?: (credits: number) => void;
  /** Debug tab: current energy value. */
  energy?: number;
  /** Debug tab: handler for setting energy. */
  onSetEnergy?: (energy: number) => void;
  /** Debug tab: the Minigames section (every game's parameters). */
  minigameDebug?: MinigameDebugProps;
  /** Nav tab callbacks, wired to gameReducer by the shell. */
  onEditModeNodeTap?: (nodeId: string) => void;
  onClearRoute?: () => void;
  onSaveCourse?: () => void;
  /** Begin Transit is offered only where the state machine allows warp. */
  warpAvailable?: boolean;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  /** False until the current system is scanned (drives the Scan System CTA). */
  isCurrentSystemScanned?: boolean;
  onScanSystem?: () => void;
  /** Nav tab: lanes the player knows are pirated (never the seeded truth). */
  piratedEdgeIds?: readonly string[];
  /** Nav tab: per-star map tags (★ Codex target, PORT, unscanned). */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  /** Nav tab: per-lane intel for the Risk lens, by edge id. */
  laneIntel?: Readonly<Record<string, LaneIntelView>>;
  /** Nav tab: the planned route's peek sheet content. */
  routeSheet?: RouteSheetView | null;
  /** Nav tab: Launch Probe control and in-flight probe markers. */
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  /** Nav tab: the ship's live position on its active lane, or null when parked. */
  activeTransit?: ActiveTransitVisual | null;
}

function renderNavPanel(data: BottomDrawerTabData, onCollapse: () => void) {
  return (
    <NavTab
      nodes={data.nodes}
      edges={data.edges}
      piratedEdgeIds={data.piratedEdgeIds}
      nodeTags={data.nodeTags}
      laneIntel={data.laneIntel}
      routeSheet={data.routeSheet}
      currentLocationId={data.currentLocationId}
      routeAnchorId={data.routeAnchorId}
      activeRoute={data.activeRoute}
      currentEnergy={data.currentEnergy}
      maxEnergy={data.maxEnergy}
      summary={data.summary}
      routeError={data.routeError}
      onEditModeNodeTap={data.onEditModeNodeTap}
      onClearRoute={data.onClearRoute}
      onSaveCourse={data.onSaveCourse}
      warpAvailable={data.warpAvailable}
      onRemoveStopAtIndex={data.onRemoveStopAtIndex}
      onEngageWarp={() => {
        data.onEngageWarp?.();
        // Engage warp hands the screen back: close the drawer so the transit is visible.
        onCollapse();
      }}
      isCurrentSystemScanned={data.isCurrentSystemScanned}
      onScanSystem={data.onScanSystem}
      probeLaunch={data.probeLaunch}
      probeMarkers={data.probeMarkers}
      activeTransit={data.activeTransit}
    />
  );
}

function renderGamePanel(data: BottomDrawerTabData) {
  return <LazyGameTab {...(data.game ?? {})} showWipFeatures={data.showWipFeatures ?? false} />;
}

/** A practice run leaves the menu, so the game it starts is not hidden behind the Developer panel. */
function minigameDebugLeavingMenu(
  debug: BottomDrawerTabData['minigameDebug'],
  onCollapse: () => void
): BottomDrawerTabData['minigameDebug'] {
  if (debug === undefined) return undefined;
  return {
    ...debug,
    onStart: (kind) => {
      debug.onStart(kind);
      onCollapse();
    },
  };
}

function renderDebugPanel(data: BottomDrawerTabData, onCollapse: () => void) {
  return (
    <LazyDebugTab
      showWipFeatures={data.showWipFeatures ?? false}
      onToggleShowWipFeatures={data.onToggleShowWipFeatures ?? noop}
      credits={data.credits ?? 0}
      onSetCredits={data.onSetCredits ?? noop}
      energy={data.energy ?? 0}
      maxEnergy={data.maxEnergy ?? 100}
      onSetEnergy={data.onSetEnergy ?? noop}
      minigameDebug={minigameDebugLeavingMenu(data.minigameDebug, onCollapse)}
    />
  );
}

export function renderDrawerPanel(
  tab: DrawerTabId,
  data: BottomDrawerTabData,
  onCollapse: () => void
) {
  switch (tab) {
    case 'nav':
      return renderNavPanel(data, onCollapse);
    case 'cargo':
      return (
        <CargoTab
          cargoHold={data.cargoHold}
          contracts={data.contracts}
          nameOf={data.systemNameOf}
        />
      );
    case 'chat':
      return <ChatTab {...data.chat} />;
    case 'log':
      return (
        <LogTab
          logEntries={data.logEntries}
          contractAlerts={data.contractAlerts}
          onDismissContractAlert={data.onDismissContractAlert}
        />
      );
    case 'game':
      return renderGamePanel(data);
    case 'achievements':
      return renderAchievementsPanel(data);
    case 'debug':
      return renderDebugPanel(data, onCollapse);
  }
}

export function renderAchievementsPanel(data: BottomDrawerTabData) {
  const empty: AchievementsViewModel = {
    items: [],
    unlockedCount: 0,
    totalCount: 0,
    nextGoal: null,
  };
  return (
    <AchievementsTab
      viewModel={data.achievementsViewModel ?? empty}
      discoveredElementIds={data.discoveredElementIds}
      hintedElementIds={data.hintedElementIds}
      hintSources={data.hintSources}
      whereNext={data.whereNext}
      onGoToDestination={data.onGoToDestination}
    />
  );
}

const DEFAULT_TABS: DrawerTabId[] = ['nav', 'cargo', 'chat', 'log', 'debug'];

/** Return the ordered tab list, keeping 'debug' last when it is enabled. */
export function resolveTabs(tabs: DrawerTabId[] | undefined, debugEnabled: boolean): DrawerTabId[] {
  const list = (tabs?.length ? tabs : DEFAULT_TABS).filter(
    (tab) => tab !== 'debug' || debugEnabled
  );
  if (debugEnabled && list.includes('debug') && list[list.length - 1] !== 'debug') {
    list.splice(list.indexOf('debug'), 1);
    list.push('debug');
  }
  return list;
}
