import type { GameState } from '@/engine/gameStateMachine.types';
import type { CopilotSession } from '@/lib/copilotSession';
import type { PyBotState } from '@/pybot/runner';
import type { IdeProblem } from '../check/problems';
import type { ScriptRecord } from '../library/schema';
import type { DebugRunResult } from '../sim/debugSession';
import type { IdeChatStepResult } from '../sim/ideChat';
import type { IdeLogEntry, IdeLogFilter } from '../sim/ideLogs';
import type { RunSummary, StepSessionResult, TrialOutcome } from '../sim/session';

export type BottomTab = 'problems' | 'console' | 'memory' | 'reference';

export interface LibraryScript {
  readonly record: ScriptRecord;
  readonly problems: readonly IdeProblem[];
}

export type IdeDialog =
  | { readonly kind: 'rename'; readonly draft: string }
  | { readonly kind: 'import'; readonly problem: string | null }
  | { readonly kind: 'forkSave'; readonly problem: string | null };

export interface IdeState {
  readonly scripts: readonly LibraryScript[];
  readonly activeId: string;
  readonly revision: number;
  readonly dialog: IdeDialog | null;
  readonly notices: readonly string[];
  readonly persistent: boolean;
  readonly seed: string;
  readonly seedDraft: string;
  readonly gameState: GameState;
  readonly pybot: PyBotState;
  readonly debugSession: DebugRunResult | null;
  readonly lastTrial: TrialOutcome | null;
  readonly lastRunSummary: RunSummary | null;
  readonly lastCommands: readonly string[];
  readonly consoleLines: readonly string[];
  readonly chat: CopilotSession;
  readonly chatDraft: string;
  readonly ideLogs: readonly IdeLogEntry[];
  readonly logFilter: IdeLogFilter;
  readonly logSeq: number;
  readonly showWhitespace: boolean;
  readonly bottomTab: BottomTab;
}

export type IdeAction =
  | { readonly type: 'edited'; readonly source: string }
  | { readonly type: 'selected'; readonly id: string }
  | { readonly type: 'added'; readonly record: ScriptRecord }
  | { readonly type: 'renamed'; readonly id: string; readonly name: string }
  | { readonly type: 'dialogOpened'; readonly kind: 'rename' | 'import' | 'forkSave' }
  | { readonly type: 'renameDrafted'; readonly draft: string }
  | { readonly type: 'importProblem'; readonly message: string }
  | { readonly type: 'forkSaveProblem'; readonly message: string }
  | { readonly type: 'dialogClosed' }
  | { readonly type: 'noticed'; readonly message: string }
  | { readonly type: 'noticesCleared' }
  | { readonly type: 'seedDrafted'; readonly draft: string }
  | {
      readonly type: 'sessionForked';
      readonly seed: string;
      readonly gameState: GameState;
      readonly notice?: string;
    }
  | { readonly type: 'checkedNow' }
  | { readonly type: 'trialCompleted'; readonly outcome: TrialOutcome }
  | { readonly type: 'stepCompleted'; readonly result: StepSessionResult }
  | { readonly type: 'debugUpdated'; readonly result: DebugRunResult }
  | { readonly type: 'debugFrameSelected'; readonly index: number }
  | { readonly type: 'debugCleared' }
  | { readonly type: 'chatDrafted'; readonly draft: string }
  | { readonly type: 'chatSubmitted'; readonly input: string; readonly result: IdeChatStepResult }
  | { readonly type: 'chatResolved'; readonly label: string; readonly result: IdeChatStepResult }
  | { readonly type: 'logFilterSelected'; readonly filter: IdeLogFilter }
  | { readonly type: 'logsCleared' }
  | { readonly type: 'whitespaceToggled' }
  | { readonly type: 'bottomTabSelected'; readonly tab: BottomTab };
