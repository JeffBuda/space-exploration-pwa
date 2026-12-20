import { problemsOf, type IdeProblem } from '../check/problems';
import { applyPatch, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary } from '../library/scriptStore';

/** A saved script with what Check says about its text. */
export interface LibraryScript {
  readonly record: ScriptRecord;
  readonly problems: readonly IdeProblem[];
}

export type IdeDialog =
  | { readonly kind: 'rename'; readonly draft: string }
  | { readonly kind: 'import'; readonly problem: string | null };

/** What the IDE keeps between renders. CodeMirror owns the text; `revision` remounts it when the script changes. */
export interface IdeState {
  readonly scripts: readonly LibraryScript[];
  readonly activeId: string;
  readonly revision: number;
  readonly dialog: IdeDialog | null;
  readonly notices: readonly string[];
  readonly persistent: boolean;
}

export type IdeAction =
  | { readonly type: 'edited'; readonly source: string }
  | { readonly type: 'selected'; readonly id: string }
  | { readonly type: 'added'; readonly record: ScriptRecord }
  | { readonly type: 'renamed'; readonly id: string; readonly name: string }
  | { readonly type: 'dialogOpened'; readonly kind: 'rename' | 'import' }
  | { readonly type: 'renameDrafted'; readonly draft: string }
  | { readonly type: 'importProblem'; readonly message: string }
  | { readonly type: 'dialogClosed' }
  | { readonly type: 'noticed'; readonly message: string }
  | { readonly type: 'noticesCleared' };

const entryOf = (record: ScriptRecord): LibraryScript => ({
  record,
  problems: problemsOf(record.source),
});

/** The first script is open when the IDE starts, as the library returned them. */
export function createIdeState(library: OpenedLibrary): IdeState {
  return {
    scripts: library.scripts.map(entryOf),
    activeId: library.scripts[0]?.id ?? '',
    revision: 0,
    dialog: null,
    notices: library.notices,
    persistent: library.persistent,
  };
}

export function activeScript(state: IdeState): LibraryScript | undefined {
  return state.scripts.find((entry) => entry.record.id === state.activeId);
}

const mapScript = (
  state: IdeState,
  id: string,
  change: (record: ScriptRecord) => ScriptRecord
): readonly LibraryScript[] =>
  state.scripts.map((entry) => (entry.record.id === id ? entryOf(change(entry.record)) : entry));

function editActive(state: IdeState, source: string): IdeState {
  const active = activeScript(state);
  if (active === undefined || active.record.source === source) {
    return state;
  }
  return {
    ...state,
    scripts: mapScript(state, state.activeId, (record) => applyPatch(record, { source })),
  };
}

function selectScript(state: IdeState, id: string): IdeState {
  const exists = state.scripts.some((entry) => entry.record.id === id);
  if (!exists || id === state.activeId) {
    return state;
  }
  return { ...state, activeId: id, revision: state.revision + 1 };
}

function draftName(state: IdeState, draft: string): IdeState {
  return state.dialog?.kind === 'rename' ? { ...state, dialog: { kind: 'rename', draft } } : state;
}

/** A problem with the file or text being imported shows in the import dialog; with no dialog open, it is a notice. */
function importProblem(state: IdeState, message: string): IdeState {
  return state.dialog?.kind === 'import'
    ? { ...state, dialog: { kind: 'import', problem: message } }
    : { ...state, notices: [...state.notices, message] };
}

function openDialog(state: IdeState, kind: 'rename' | 'import'): IdeState {
  if (kind === 'import') {
    return { ...state, dialog: { kind: 'import', problem: null } };
  }
  return { ...state, dialog: { kind: 'rename', draft: activeScript(state)?.record.name ?? '' } };
}

type ScriptAction = Extract<
  IdeAction,
  { readonly type: 'edited' | 'selected' | 'added' | 'renamed' }
>;
type PanelAction = Exclude<IdeAction, ScriptAction>;

const isScriptAction = (action: IdeAction): action is ScriptAction =>
  action.type === 'edited' ||
  action.type === 'selected' ||
  action.type === 'added' ||
  action.type === 'renamed';

/** The place a new script takes: after every script already in the library. */
export function nextOrder(state: IdeState): number {
  return state.scripts.reduce((highest, entry) => Math.max(highest, entry.record.order), 0) + 1;
}

function scriptReducer(state: IdeState, action: ScriptAction): IdeState {
  switch (action.type) {
    case 'edited':
      return editActive(state, action.source);
    case 'selected':
      return selectScript(state, action.id);
    case 'added':
      return {
        ...state,
        scripts: [...state.scripts, entryOf(action.record)],
        activeId: action.record.id,
        revision: state.revision + 1,
        dialog: null,
      };
    case 'renamed':
      return {
        ...state,
        scripts: mapScript(state, action.id, (record) => applyPatch(record, { name: action.name })),
        dialog: null,
      };
  }
}

function panelReducer(state: IdeState, action: PanelAction): IdeState {
  switch (action.type) {
    case 'dialogOpened':
      return openDialog(state, action.kind);
    case 'renameDrafted':
      return draftName(state, action.draft);
    case 'importProblem':
      return importProblem(state, action.message);
    case 'dialogClosed':
      return { ...state, dialog: null };
    case 'noticed':
      return { ...state, notices: [...state.notices, action.message] };
    case 'noticesCleared':
      return { ...state, notices: [] };
  }
}

export function ideReducer(state: IdeState, action: IdeAction): IdeState {
  return isScriptAction(action) ? scriptReducer(state, action) : panelReducer(state, action);
}
