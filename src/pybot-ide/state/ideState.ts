import type { GameState } from '@/engine/gameStateMachine.types';
import { createIdlePyBot, type PyBotState } from '@/pybot/runner';
import { problemsOf, type IdeProblem } from '../check/problems';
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
  readonly lastTrial: TrialOutcome | null;
  readonly lastRunSummary: RunSummary | null;
  readonly lastCommands: readonly string[];
  readonly consoleLines: readonly string[];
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
  | { readonly type: 'whitespaceToggled' }
  | { readonly type: 'bottomTabSelected'; readonly tab: BottomTab };

const entryOf = (record: ScriptRecord): LibraryScript => ({
  record,
  problems: problemsOf(record.source),
});

export function createIdeState(library: OpenedLibrary): IdeState {
  return {
    scripts: library.scripts.map(entryOf),
    activeId: library.scripts[0]?.id ?? '',
    revision: 0,
    dialog: null,
    notices: library.notices,
    persistent: library.persistent,
    seed: DEFAULT_SEED,
    seedDraft: DEFAULT_SEED,
    gameState: createSeedGameState(DEFAULT_SEED),
    pybot: createIdlePyBot(0),
    lastTrial: null,
    lastRunSummary: null,
    lastCommands: [],
    consoleLines: [],
    showWhitespace: false,
    bottomTab: 'problems',
  };
}

export function activeScript(state: IdeState): LibraryScript | undefined {
  return state.scripts.find((entry) => entry.record.id === state.activeId);
}

export function nextOrder(state: IdeState): number {
  return state.scripts.reduce((highest, entry) => Math.max(highest, entry.record.order), 0) + 1;
}

const mapScript = (
  state: IdeState,
  id: string,
  change: (record: ScriptRecord) => ScriptRecord
): readonly LibraryScript[] =>
  state.scripts.map((entry) => (entry.record.id === id ? entryOf(change(entry.record)) : entry));

function editActive(state: IdeState, source: string): IdeState {
  const active = activeScript(state);
  if (active === undefined || active.record.source === source) return state;
  return { ...state, scripts: mapScript(state, state.activeId, (r) => applyPatch(r, { source })) };
}

function selectScript(state: IdeState, id: string): IdeState {
  if (id === state.activeId || !state.scripts.some((entry) => entry.record.id === id)) return state;
  return { ...state, activeId: id, revision: state.revision + 1 };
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
      scripts: state.scripts.map((entry) => entryOf(entry.record)),
      bottomTab: 'problems',
    };
  }
  if (action.type === 'trialCompleted') {
    return {
      ...state,
      lastTrial: action.outcome,
      lastRunSummary: trialSummary(action.outcome),
      consoleLines: action.outcome.status === 'check-error' ? [] : action.outcome.consoleLines,
      bottomTab: 'console',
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
    bottomTab: 'console',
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

function forkSession(s: IdeState, seed: string, gameState: GameState, notice?: string): IdeState {
  return {
    ...s,
    seed,
    seedDraft: seed,
    gameState,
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
  selected: (s, a) => (a.type === 'selected' ? selectScript(s, a.id) : s),
  added: (s, a) =>
    a.type === 'added'
      ? {
          ...s,
          scripts: [...s.scripts, entryOf(a.record)],
          activeId: a.record.id,
          revision: s.revision + 1,
          dialog: null,
        }
      : s,
  renamed: (s, a) =>
    a.type === 'renamed'
      ? { ...s, scripts: mapScript(s, a.id, (r) => applyPatch(r, { name: a.name })), dialog: null }
      : s,
  dialogOpened: (s, a) => (a.type === 'dialogOpened' ? applyDialogAction(s, a) : s),
  renameDrafted: (s, a) => (a.type === 'renameDrafted' ? applyDialogAction(s, a) : s),
  importProblem: (s, a) => (a.type === 'importProblem' ? applyDialogAction(s, a) : s),
  forkSaveProblem: (s, a) => (a.type === 'forkSaveProblem' ? applyDialogAction(s, a) : s),
  dialogClosed: (s, a) => (a.type === 'dialogClosed' ? applyDialogAction(s, a) : s),
  noticed: (s, a) => (a.type === 'noticed' ? { ...s, notices: [...s.notices, a.message] } : s),
  noticesCleared: (s) => ({ ...s, notices: [] }),
  seedDrafted: (s, a) => (a.type === 'seedDrafted' ? { ...s, seedDraft: a.draft } : s),
  sessionForked: (s, a) =>
    a.type === 'sessionForked' ? forkSession(s, a.seed, a.gameState, a.notice) : s,
  checkedNow: (s, a) => (a.type === 'checkedNow' ? applyRunAction(s, a) : s),
  trialCompleted: (s, a) => (a.type === 'trialCompleted' ? applyRunAction(s, a) : s),
  stepCompleted: (s, a) => (a.type === 'stepCompleted' ? applyRunAction(s, a) : s),
  whitespaceToggled: (s) => ({ ...s, showWhitespace: !s.showWhitespace }),
  bottomTabSelected: (s, a) => (a.type === 'bottomTabSelected' ? { ...s, bottomTab: a.tab } : s),
});

export function ideReducer(state: IdeState, action: IdeAction): IdeState {
  return REDUCERS[action.type](state, action);
}
