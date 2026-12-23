import type { Dispatch } from 'react';
import {
  cleanScriptName,
  exportFileName,
  importFromFile,
  importFromPaste,
  nextScriptName,
  type ImportOutcome,
} from '../library/scriptFile';
import { newRecord, type ScriptPatch, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary, ScriptShell, ScriptStore } from '../library/scriptStore';
import { STARTER_SOURCE } from '../samples/starter';
import { activeScript, nextOrder, type IdeAction, type IdeState } from './ideState';
import { forkCommands, runCommands } from './simCommands';

const SAVE_FAILED = 'This script could not be saved. Export it to keep a copy.';
const READ_FAILED = 'That file could not be read.';

export interface IdeCommands {
  readonly edit: (source: string) => void;
  /** Writes the text to the library; the editor calls it with its own text on Ctrl/Cmd+S. */
  readonly save: (source: string) => void;
  readonly select: (id: string) => void;
  readonly closeTab: (id: string) => void;
  readonly confirmCloseSave: () => void;
  readonly confirmCloseDiscard: () => void;
  readonly newScript: () => void;
  readonly exportScript: () => void;
  readonly openRename: () => void;
  readonly draftName: (draft: string) => void;
  readonly confirmRename: () => void;
  readonly openImport: () => void;
  readonly importFile: (file: File) => void;
  readonly importPaste: (text: string) => void;
  readonly closeDialog: () => void;
  readonly dismissNotices: () => void;
  readonly draftSeed: (draft: string) => void;
  readonly applyNewSeed: () => void;
  readonly openForkSave: () => void;
  readonly forkSaveFile: (file: File) => void;
  readonly forkSavePaste: (json: string) => void;
  readonly forkLocalSave: () => void;
  readonly checkNow: () => void;
  readonly trialRun: () => void;
  readonly stepRun: () => void;
  readonly resetSession: () => void;
  readonly copyFaultDump: () => void;
  readonly copyLog: (text: string) => void;
  readonly toggleWhitespace: () => void;
  readonly toggleReference: () => void;
}

interface Writes {
  readonly create: (record: ScriptRecord) => void;
  readonly update: (id: string, patch: ScriptPatch) => void;
}

interface Session {
  readonly state: IdeState;
  readonly dispatch: Dispatch<IdeAction>;
  readonly writes: Writes;
  readonly shell: ScriptShell;
}

type Group<Names extends keyof IdeCommands> = Pick<IdeCommands, Names>;

function writesFor(dispatch: Dispatch<IdeAction>, store: ScriptStore): Writes {
  const failed = (): void => {
    dispatch({ type: 'noticed', message: SAVE_FAILED });
  };
  return {
    create: (record) => {
      store.create(record).catch(failed);
    },
    update: (id, patch) => {
      store.update(id, patch).catch(failed);
    },
  };
}

function addScript(session: Session, name: string, source: string): void {
  const record = newRecord(session.shell.newId(), name, source, nextOrder(session.state));
  session.dispatch({ type: 'added', record });
  session.writes.create(record);
}

function scriptCommands(
  session: Session
): Group<'edit' | 'save' | 'select' | 'newScript' | 'exportScript'> {
  const { state, dispatch, writes, shell } = session;
  return {
    edit: (source) => {
      dispatch({ type: 'edited', source });
    },
    save: (source) => {
      dispatch({ type: 'saved', id: state.activeId, source });
      writes.update(state.activeId, { source });
    },
    select: (id) => {
      dispatch({ type: 'selected', id });
    },
    newScript: () => {
      addScript(session, nextScriptName(state.scripts.length), STARTER_SOURCE);
    },
    exportScript: () => {
      const active = activeScript(state);
      if (active !== undefined)
        shell.download(exportFileName(active.record.name), active.record.source);
    },
  };
}

function tabCommands(
  session: Session
): Group<'closeTab' | 'confirmCloseSave' | 'confirmCloseDiscard'> {
  const { state, dispatch, writes } = session;
  const closing = (): string | null => (state.dialog?.kind === 'closeTab' ? state.dialog.id : null);
  return {
    closeTab: (id) => {
      dispatch({ type: 'closeTabAsked', id });
    },
    confirmCloseSave: () => {
      const id = closing();
      const entry = state.scripts.find((candidate) => candidate.record.id === id);
      if (id === null || entry === undefined) return;
      const { source } = entry.record;
      dispatch({ type: 'saved', id, source });
      dispatch({ type: 'tabClosed', id, discard: false });
      writes.update(id, { source });
    },
    confirmCloseDiscard: () => {
      const id = closing();
      if (id !== null) dispatch({ type: 'tabClosed', id, discard: true });
    },
  };
}

function renameCommands(session: Session): Group<'openRename' | 'draftName' | 'confirmRename'> {
  const { state, dispatch, writes } = session;
  return {
    openRename: () => {
      dispatch({ type: 'dialogOpened', kind: 'rename' });
    },
    draftName: (draft) => {
      dispatch({ type: 'renameDrafted', draft });
    },
    confirmRename: () => {
      if (state.dialog?.kind !== 'rename') return;
      const name = cleanScriptName(state.dialog.draft);
      dispatch({ type: 'renamed', id: state.activeId, name });
      writes.update(state.activeId, { name });
    },
  };
}

function importCommands(session: Session): Group<'openImport' | 'importFile' | 'importPaste'> {
  const { dispatch, shell } = session;
  const finishImport = (outcome: ImportOutcome): void => {
    if (outcome.ok) addScript(session, outcome.name, outcome.source);
    else dispatch({ type: 'importProblem', message: outcome.reason });
  };
  return {
    openImport: () => {
      dispatch({ type: 'dialogOpened', kind: 'import' });
    },
    importFile: (file) => {
      shell.readText(file).then(
        (text) => {
          finishImport(importFromFile(file.name, text));
        },
        () => {
          dispatch({ type: 'importProblem', message: READ_FAILED });
        }
      );
    },
    importPaste: (text) => {
      finishImport(importFromPaste(text));
    },
  };
}

function uiCommands(
  dispatch: Dispatch<IdeAction>
): Group<'closeDialog' | 'dismissNotices' | 'toggleWhitespace' | 'toggleReference'> {
  return {
    closeDialog: () => {
      dispatch({ type: 'dialogClosed' });
    },
    dismissNotices: () => {
      dispatch({ type: 'noticesCleared' });
    },
    toggleWhitespace: () => {
      dispatch({ type: 'whitespaceToggled' });
    },
    toggleReference: () => {
      dispatch({ type: 'referenceToggled' });
    },
  };
}

export function ideCommands(
  state: IdeState,
  dispatch: Dispatch<IdeAction>,
  library: OpenedLibrary,
  shell: ScriptShell
): IdeCommands {
  const session: Session = { state, dispatch, shell, writes: writesFor(dispatch, library.store) };
  return {
    ...scriptCommands(session),
    ...tabCommands(session),
    ...renameCommands(session),
    ...importCommands(session),
    ...forkCommands(session),
    ...runCommands(session),
    ...uiCommands(dispatch),
  };
}
