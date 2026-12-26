import type { LogTransition } from '@/components/elements/logRows';
import type { GameState } from '@/engine/gameStateMachine.types';
import { createIdlePyBot, type PyBotState } from '@/pybot/runner';
import { applyPatch, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary } from '../library/scriptStore';
import {
  createSeedGameState,
  DEFAULT_SEED,
  type RunSummary,
  type StepSessionResult,
  type TrialOutcome,
} from '../sim/session';
import { stepSummary, trialSummary } from './runState';
import type { IdeDialog } from './dialogTypes';
import { entryOf, mapScript, withRecord, type LibraryScript } from './scriptEntries';
import { askToClose, closeTab, saveScript, selectScript } from './tabState';
import { withStepRun, withTrialRun, type VmRun } from './vmRuns';

export type { IdeDialog } from './dialogTypes';
export { isDirty, type LibraryScript } from './scriptEntries';

/** The most Log entries the IDE keeps; older ones fall off the front. */
export const MAX_GAME_LOG = 500;

/** Where the test game came from: a fresh universe of a seed, or a copy of a real save. */
export type SessionOrigin = 'seed' | 'save';

export interface IdeState {
  readonly scripts: readonly LibraryScript[];
  /** The tabs, left to right. Every other script stays in the library until it is opened. */
  readonly openIds: readonly string[];
  /** The script in front; empty when every tab is closed. */
  readonly activeId: string;
  readonly revision: number;
  readonly dialog: IdeDialog | null;
  readonly notices: readonly string[];
  readonly persistent: boolean;
  readonly seed: string;
  readonly seedDraft: string;
  readonly gameState: GameState;
  /** The game the session began from; Reset returns to it. */
  readonly baseState: GameState;
  readonly origin: SessionOrigin;
  readonly gameLog: readonly LogTransition[];
  /** The last few Trial runs and Steps with their instruction trace, oldest first. */
  readonly vmRuns: readonly VmRun[];
  readonly pybot: PyBotState;
  readonly lastTrial: TrialOutcome | null;
  readonly lastRunSummary: RunSummary | null;
  readonly lastCommands: readonly string[];
  readonly consoleLines: readonly string[];
  readonly showWhitespace: boolean;
  readonly referenceOpen: boolean;
}

export type IdeAction =
  | { readonly type: 'edited'; readonly source: string }
  | { readonly type: 'saved'; readonly id: string; readonly source: string }
  | { readonly type: 'selected'; readonly id: string }
  | { readonly type: 'tabClosed'; readonly id: string; readonly discard: boolean }
  | { readonly type: 'added'; readonly record: ScriptRecord }
  | { readonly type: 'renamed'; readonly id: string; readonly name: string }
  | { readonly type: 'dialogOpened'; readonly kind: 'rename' | 'import' | 'forkSave' }
  | { readonly type: 'closeTabAsked'; readonly id: string }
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
      readonly origin?: SessionOrigin;
      readonly notice?: string;
    }
  | { readonly type: 'checkedNow' }
  | { readonly type: 'trialCompleted'; readonly outcome: TrialOutcome }
  | { readonly type: 'stepCompleted'; readonly result: StepSessionResult }
  | { readonly type: 'whitespaceToggled' }
  | { readonly type: 'referenceToggled' };

export function createIdeState(library: OpenedLibrary): IdeState {
  const firstId = library.scripts.at(0)?.id;
  const seedState = createSeedGameState(DEFAULT_SEED);
  return {
    scripts: library.scripts.map((record) => entryOf(record)),
    openIds: firstId === undefined ? [] : [firstId],
    activeId: firstId ?? '',
    revision: 0,
    dialog: null,
    notices: library.notices,
    persistent: library.persistent,
    seed: DEFAULT_SEED,
    seedDraft: DEFAULT_SEED,
    gameState: seedState,
    baseState: seedState,
    origin: 'seed',
    gameLog: [],
    vmRuns: [],
    pybot: createIdlePyBot(0),
    lastTrial: null,
    lastRunSummary: null,
    lastCommands: [],
    consoleLines: [],
    showWhitespace: false,
    referenceOpen: false,
  };
}

export function activeScript(state: IdeState): LibraryScript | undefined {
  return state.scripts.find((entry) => entry.record.id === state.activeId);
}

export function nextOrder(state: IdeState): number {
  return state.scripts.reduce((highest, entry) => Math.max(highest, entry.record.order), 0) + 1;
}

function editActive(state: IdeState, source: string): IdeState {
  const active = activeScript(state);
  if (active === undefined || active.record.source === source) return state;
  return {
    ...state,
    scripts: mapScript(state.scripts, state.activeId, (e) =>
      withRecord(e, applyPatch(e.record, { source }))
    ),
  };
}

function openDialog(state: IdeState, kind: 'rename' | 'import' | 'forkSave'): IdeState {
  const dialog: IdeDialog =
    kind === 'rename'
      ? { kind: 'rename', draft: activeScript(state)?.record.name ?? '' }
      : { kind, problem: null };
  return { ...state, dialog };
}

function dialogProblem(state: IdeState, kind: 'import' | 'forkSave', message: string): IdeState {
  return state.dialog?.kind === kind
    ? { ...state, dialog: { kind, problem: message } }
    : { ...state, notices: [...state.notices, message] };
}

function applyRunAction(
  state: IdeState,
  action: Extract<IdeAction, { readonly type: 'checkedNow' | 'trialCompleted' | 'stepCompleted' }>
): IdeState {
  if (action.type === 'checkedNow') {
    return {
      ...state,
      scripts: state.scripts.map((entry) => withRecord(entry, entry.record)),
    };
  }
  if (action.type === 'trialCompleted') {
    return {
      ...state,
      lastTrial: action.outcome,
      lastRunSummary: trialSummary(action.outcome),
      consoleLines: action.outcome.status === 'check-error' ? [] : action.outcome.consoleLines,
      vmRuns: withTrialRun(state.vmRuns, action.outcome),
    };
  }
  return {
    ...state,
    gameState: action.result.state,
    pybot: action.result.pybot,
    lastTrial: null,
    lastRunSummary: stepSummary(action.result),
    lastCommands: action.result.lastCommands,
    consoleLines: action.result.consoleLines,
    gameLog: [...state.gameLog, ...action.result.log].slice(-MAX_GAME_LOG),
    vmRuns: withStepRun(state.vmRuns, action.result),
  };
}

function applyDialogAction(
  state: IdeState,
  action: Extract<
    IdeAction,
    {
      readonly type:
        'dialogOpened' | 'renameDrafted' | 'importProblem' | 'forkSaveProblem' | 'dialogClosed';
    }
  >
): IdeState {
  if (action.type === 'dialogOpened') return openDialog(state, action.kind);
  if (action.type === 'dialogClosed') return { ...state, dialog: null };
  if (action.type === 'importProblem') return dialogProblem(state, 'import', action.message);
  if (action.type === 'forkSaveProblem') return dialogProblem(state, 'forkSave', action.message);
  return state.dialog?.kind === 'rename'
    ? { ...state, dialog: { kind: 'rename', draft: action.draft } }
    : state;
}

function forkSession(
  s: IdeState,
  fork: Extract<IdeAction, { readonly type: 'sessionForked' }>
): IdeState {
  const { seed, gameState, notice, origin = 'seed' } = fork;
  return {
    ...s,
    seed,
    seedDraft: seed,
    gameState,
    baseState: gameState,
    origin,
    gameLog: [],
    vmRuns: [],
    pybot: createIdlePyBot(0),
    lastTrial: null,
    lastRunSummary: null,
    lastCommands: [],
    consoleLines: [],
    dialog: null,
    notices: notice === undefined ? s.notices : [...s.notices, notice],
  };
}

type ReducerStep = (state: IdeState, action: IdeAction) => IdeState;

const REDUCERS: Readonly<Record<IdeAction['type'], ReducerStep>> = Object.freeze({
  edited: (s, a) => (a.type === 'edited' ? editActive(s, a.source) : s),
  saved: (s, a) => (a.type === 'saved' ? saveScript(s, a.id, a.source) : s),
  selected: (s, a) => (a.type === 'selected' ? selectScript(s, a.id) : s),
  tabClosed: (s, a) => (a.type === 'tabClosed' ? closeTab(s, a.id, a.discard) : s),
  closeTabAsked: (s, a) => (a.type === 'closeTabAsked' ? askToClose(s, a.id) : s),
  added: (s, a) =>
    a.type === 'added'
      ? {
          ...s,
          scripts: [...s.scripts, entryOf(a.record)],
          openIds: [...s.openIds, a.record.id],
          activeId: a.record.id,
          revision: s.revision + 1,
          dialog: null,
        }
      : s,
  renamed: (s, a) =>
    a.type === 'renamed'
      ? {
          ...s,
          scripts: mapScript(s.scripts, a.id, (e) =>
            withRecord(e, applyPatch(e.record, { name: a.name }))
          ),
          dialog: null,
        }
      : s,
  dialogOpened: (s, a) => (a.type === 'dialogOpened' ? applyDialogAction(s, a) : s),
  renameDrafted: (s, a) => (a.type === 'renameDrafted' ? applyDialogAction(s, a) : s),
  importProblem: (s, a) => (a.type === 'importProblem' ? applyDialogAction(s, a) : s),
  forkSaveProblem: (s, a) => (a.type === 'forkSaveProblem' ? applyDialogAction(s, a) : s),
  dialogClosed: (s, a) => (a.type === 'dialogClosed' ? applyDialogAction(s, a) : s),
  noticed: (s, a) => (a.type === 'noticed' ? { ...s, notices: [...s.notices, a.message] } : s),
  noticesCleared: (s) => ({ ...s, notices: [] }),
  seedDrafted: (s, a) => (a.type === 'seedDrafted' ? { ...s, seedDraft: a.draft } : s),
  sessionForked: (s, a) => (a.type === 'sessionForked' ? forkSession(s, a) : s),
  checkedNow: (s, a) => (a.type === 'checkedNow' ? applyRunAction(s, a) : s),
  trialCompleted: (s, a) => (a.type === 'trialCompleted' ? applyRunAction(s, a) : s),
  stepCompleted: (s, a) => (a.type === 'stepCompleted' ? applyRunAction(s, a) : s),
  whitespaceToggled: (s) => ({ ...s, showWhitespace: !s.showWhitespace }),
  referenceToggled: (s) => ({ ...s, referenceOpen: !s.referenceOpen }),
});

export function ideReducer(state: IdeState, action: IdeAction): IdeState {
  return REDUCERS[action.type](state, action);
}
