import type { GameState } from '@/engine/gameStateMachine.types';
import { createIdlePyBot } from '@/pybot/runner';
import { problemsOf } from '../check/problems';
import { applyPatch, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary } from '../library/scriptStore';
import { createIdeChatSession } from '../sim/ideChat';
import { createSeedGameState, DEFAULT_SEED } from '../sim/session';
import {
  applyChatResolved,
  applyChatSubmitted,
  applyDebugFrameSelected,
  applyDebugUpdated,
  applyLogFilter,
  applyStepCompleted,
  applyTrialCompleted,
} from './debugReducers';
import type { BottomTab, IdeAction, IdeDialog, IdeState, LibraryScript } from './ideTypes';

export type { BottomTab, IdeAction, IdeDialog, IdeState, LibraryScript };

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
    debugSession: null,
    lastTrial: null,
    lastRunSummary: null,
    lastCommands: [],
    consoleLines: [],
    chat: createIdeChatSession(),
    chatDraft: '',
    ideLogs: [],
    logFilter: 'all',
    logSeq: 1,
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
  return {
    ...state,
    debugSession: null,
    scripts: mapScript(state, state.activeId, (r) => applyPatch(r, { source })),
  };
}

function selectScript(state: IdeState, id: string): IdeState {
  if (id === state.activeId || !state.scripts.some((entry) => entry.record.id === id)) return state;
  return { ...state, activeId: id, revision: state.revision + 1, debugSession: null };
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
    debugSession: null,
    lastTrial: null,
    lastRunSummary: null,
    lastCommands: [],
    consoleLines: [],
    chat: createIdeChatSession(),
    chatDraft: '',
    ideLogs: [],
    logSeq: 1,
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
          debugSession: null,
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
  checkedNow: (s) => ({
    ...s,
    scripts: s.scripts.map((entry) => entryOf(entry.record)),
    bottomTab: 'problems',
  }),
  trialCompleted: (s, a) => (a.type === 'trialCompleted' ? applyTrialCompleted(s, a.outcome) : s),
  stepCompleted: (s, a) => (a.type === 'stepCompleted' ? applyStepCompleted(s, a.result) : s),
  debugUpdated: (s, a) => (a.type === 'debugUpdated' ? applyDebugUpdated(s, a.result) : s),
  debugFrameSelected: (s, a) =>
    a.type === 'debugFrameSelected' ? applyDebugFrameSelected(s, a.index) : s,
  debugCleared: (s) => ({ ...s, debugSession: null }),
  chatDrafted: (s, a) => (a.type === 'chatDrafted' ? { ...s, chatDraft: a.draft } : s),
  chatSubmitted: (s, a) =>
    a.type === 'chatSubmitted' ? applyChatSubmitted(s, a.input, a.result) : s,
  chatResolved: (s, a) => (a.type === 'chatResolved' ? applyChatResolved(s, a.label, a.result) : s),
  logFilterSelected: (s, a) => (a.type === 'logFilterSelected' ? applyLogFilter(s, a.filter) : s),
  logsCleared: (s) => ({ ...s, ideLogs: [] }),
  whitespaceToggled: (s) => ({ ...s, showWhitespace: !s.showWhitespace }),
  bottomTabSelected: (s, a) => (a.type === 'bottomTabSelected' ? { ...s, bottomTab: a.tab } : s),
});

export function ideReducer(state: IdeState, action: IdeAction): IdeState {
  return REDUCERS[action.type](state, action);
}
