import type { MinigameDebugProps } from '@/lib/minigameDebug.types';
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
import type { StarMapDetail } from '@/lib/mapDetail';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import type { RouteSheetView } from '@/lib/routeSheetView';
import type { AutobotControls } from '@/lib/autobotView';
import type { FinancialAlertNotice, FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import type { FinancialsView } from '@/lib/financialsView';
import type { ActiveLoanView } from '@/lib/loanView';
import type { ChatTabProps } from './ChatTab';
import type { GameTabProps } from './GameTab';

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
  chat?: ChatTabProps;
  logEntries?: LogEntry[];
  contractAlerts?: ContractAlertEntry[];
  onDismissContractAlert?: (alertId: string) => void;
  unreadLogAlerts?: number;
  financialLedger?: readonly FinancialLedgerEntry[];
  financialAlerts?: readonly FinancialAlertNotice[];
  onDismissFinancialAlert?: (alertId: string) => void;
  /** Financials tab: the balance sheet and hourly outlook, computed on demand. */
  financials?: FinancialsView;
  /** Loans tab: active loans with live payoff figures, plus the payoff handler. */
  loans?: { loans: readonly ActiveLoanView[]; onPayoffLoan: (loanId: string) => void };
  bankruptcyCreditLimit?: number;
  onSetBankruptcyCreditLimit?: (limitCredits: number) => void;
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
  /** Nav tab: zoom-tier map detail (backdrop, expanded systems, contract lanes). */
  mapDetail?: StarMapDetail;
  /** Nav tab: the planned route's peek sheet content. */
  routeSheet?: RouteSheetView | null;
  /** Nav tab: Launch Probe control and in-flight probe markers. */
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  /** Nav tab: the ship's live position on its active lane, or null when parked. */
  activeTransit?: ActiveTransitVisual | null;
  /** Nav tab: AutoBot status pill overlay, or null while no charter runs. */
  autobot?: AutobotControls;
}
