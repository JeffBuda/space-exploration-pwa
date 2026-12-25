import type { MinigameDebugProps } from '@/lib/minigameDebug.types';
import type { AchievementsViewModel } from '@/lib/achievements';
import type { CargoSlot } from '@/engine/mapTypes';
import { type LogEntry as FormattedLogEntry, type RuntimeError } from '@/lib/logStorage';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import type { ContractFocus } from '@/lib/contractFocus';
import type { ProbeLaunchView } from '@/lib/probeView';
import { type ContractAlertEntry, type LogEntry } from './logFormat';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import type { FinancialAlertNotice, FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import type { FinancialsView } from '@/lib/financialsView';
import type { ActiveLoanView } from '@/lib/loanView';
import type { HackBotSettlement, LocatedHackBot } from '@/engine/hackBot.types';
import type { NoteDoc, NoteDocPatch } from '@/engine/notes.types';
import type { HackBotScriptChecker } from '@/lib/pybotFreighterCheck';
import type { ChatTabProps } from './ChatTab';
import type { GameTabProps } from './GameTab';
import type { PyBotTabProps } from './PyBotTab';

export interface BottomDrawerTabData {
  /** Debug tab: the energy ceiling the slider is bounded by. */
  maxEnergy?: number;
  /** Cargo tab */
  cargoHold?: CargoSlot[];
  /** Cargo tab: active contracts (passengers are never in `cargoHold`). */
  contracts?: readonly DeliveryItem[];
  /** Cargo and Next tabs: shows a contract's shortest route on the star map. */
  contractFocus?: ContractFocus;
  /** Missions ▸ Next and the desktop Goals panel: hands in a due contract (Complete Delivery). */
  onCompleteContract?: (contractId: string) => void;
  /** Hold tab: the probes aboard and how to launch one. */
  probeLaunch?: ProbeLaunchView;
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
  pybot?: PyBotTabProps;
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
  /** Comms ▸ Notes: the saved notes and their edit handlers. */
  notes?: {
    notes: readonly NoteDoc[];
    onCreateNote: (title?: string, body?: string) => void;
    onUpdateNote: (id: string, patch: NoteDocPatch) => void;
    onDeleteNote: (id: string) => void;
  };
  /** Comms ▸ Hacked Bots: the bots the player controls and the editor's actions. */
  hackedBots?: {
    bots: readonly LocatedHackBot[];
    placeLabel: (nodeId: string) => string;
    checkScript: HackBotScriptChecker;
    onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void;
    onCopyToNote: (botId: string, currentEditorSource: string) => void;
    onSetSettlement: (botId: string, settlement: HackBotSettlement) => void;
    onPause: (botId: string) => void;
    onResume: (botId: string) => void;
    /** The open editor, lifted out of the tab so another screen can open one; absent: the tab keeps its own. */
    editingId?: string | null;
    onEditingIdChange?: (botId: string | null) => void;
  };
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
}
