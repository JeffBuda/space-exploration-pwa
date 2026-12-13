import { noop } from '@/lib/noop';
import { NavTab, type NavSubTab } from './NavTab';
import { CargoTab } from './CargoTab';
import { ChatTab, type ChatTabProps } from './ChatTab';
import { GameTab, type GameTabProps } from './GameTab';
import { LogTab } from './LogTab';
import { DebugTab } from './DebugTab';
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

export interface BottomDrawerTabData {
  /** Nav tab: map nodes/edges for RouteTab */
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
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
  /** Debug tab: handler for toggling 'Show Help Bar'. */
  onToggleShowHelpBar?: () => void;
  /** Debug tab: current credits value. */
  credits?: number;
  /** Debug tab: handler for setting credits. */
  onSetCredits?: (credits: number) => void;
  /** Debug tab: current energy value. */
  energy?: number;
  /** Debug tab: handler for setting energy. */
  onSetEnergy?: (energy: number) => void;
  /** Nav tab callbacks, wired to gameReducer by the shell. */
  onEditModeNodeTap?: (nodeId: string) => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  /** False until the current system is scanned (drives the Scan System CTA). */
  isCurrentSystemScanned?: boolean;
  onScanSystem?: () => void;
  /** Cargo tab (Probes sub-tab): Launch Probe control. */
  probeLaunch?: ProbeLaunchView;
  /** Nav tab: in-flight probe markers drawn on the chart. */
  probeMarkers?: readonly ProbeMarkerView[];
  /** Nav tab: the ship's live position on its active lane, or null when parked. */
  activeTransit?: ActiveTransitVisual | null;
}

/** Session-only panel UI state the shell keeps across drawer reopen (sub-tab choice). */
export interface DrawerPanelUiState {
  navSubTab?: NavSubTab;
  onNavSubTabChange?: (subTab: NavSubTab) => void;
}

function renderNavPanel(
  data: BottomDrawerTabData,
  onCollapse: () => void,
  ui?: DrawerPanelUiState
) {
  return (
    <NavTab
      nodes={data.nodes}
      edges={data.edges}
      currentLocationId={data.currentLocationId}
      activeRoute={data.activeRoute}
      currentEnergy={data.currentEnergy}
      maxEnergy={data.maxEnergy}
      summary={data.summary}
      routeError={data.routeError}
      onEditModeNodeTap={data.onEditModeNodeTap}
      onClearRoute={data.onClearRoute}
      onRemoveStopAtIndex={data.onRemoveStopAtIndex}
      onEngageWarp={() => {
        data.onEngageWarp?.();
        // Engage warp hands the screen back: close the drawer so the transit is visible.
        onCollapse();
      }}
      isCurrentSystemScanned={data.isCurrentSystemScanned}
      onScanSystem={data.onScanSystem}
      subTab={ui?.navSubTab}
      onSubTabChange={ui?.onNavSubTabChange}
      probeMarkers={data.probeMarkers}
      activeTransit={data.activeTransit}
    />
  );
}

function renderGamePanel(data: BottomDrawerTabData) {
  return <GameTab {...(data.game ?? {})} showWipFeatures={data.showWipFeatures ?? false} />;
}

function renderDebugPanel(data: BottomDrawerTabData) {
  return (
    <DebugTab
      showWipFeatures={data.showWipFeatures ?? false}
      onToggleShowWipFeatures={data.onToggleShowWipFeatures ?? noop}
      credits={data.credits ?? 0}
      onSetCredits={data.onSetCredits ?? noop}
      energy={data.energy ?? 0}
      maxEnergy={data.maxEnergy ?? 100}
      onSetEnergy={data.onSetEnergy ?? noop}
    />
  );
}

export function renderDrawerPanel(
  tab: DrawerTabId,
  data: BottomDrawerTabData,
  onCollapse: () => void,
  ui?: DrawerPanelUiState
) {
  switch (tab) {
    case 'nav':
      return renderNavPanel(data, onCollapse, ui);
    case 'cargo':
      return (
        <CargoTab
          cargoHold={data.cargoHold}
          contracts={data.contracts}
          nameOf={data.systemNameOf}
          probeLaunch={data.probeLaunch}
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
      return renderDebugPanel(data);
  }
}

function renderAchievementsPanel(data: BottomDrawerTabData) {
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
