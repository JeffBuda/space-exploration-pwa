import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary, ScriptShell, ScriptStore } from '../library/scriptStore';
import { STARTER_SOURCE } from '../samples/starter';
import { ideCommands, type IdeCommands } from './ideCommands';
import { createIdeState, ideReducer, type IdeAction, type IdeState } from './ideState';

const record = (id: string, name: string, source = STARTER_SOURCE, order = 1): ScriptRecord => ({
  id,
  name,
  source,
  order,
  languageVersion: LANGUAGE_VERSION,
  seed: DEFAULT_SEED,
  lastMemory: {},
});

function storeWith(overrides: Partial<ScriptStore> = {}): ScriptStore {
  return {
    create: vi.fn(() => Promise.resolve()),
    update: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function libraryWith(store: ScriptStore): OpenedLibrary {
  return {
    store,
    scripts: [record('a', 'Mining'), record('b', 'Trade', 'x = 1\n', 2)],
    persistent: true,
    notices: [],
  };
}

function shellWith(overrides: Partial<ScriptShell> = {}): ScriptShell {
  return {
    readText: vi.fn(() => Promise.resolve('')),
    download: vi.fn(),
    newId: vi.fn(() => 'new-id'),
    copyText: vi.fn(() => Promise.resolve()),
    loadGameSave: vi.fn(() => Promise.resolve(null)),
    ...overrides,
  };
}

/**
 * Drives the commands the way the workspace does. Each dispatch runs the real reducer and updates the state
 * that the next `now()` call reads, so every step sees the state the previous one left.
 */
function harness(store: ScriptStore = storeWith(), shell: ScriptShell = shellWith()) {
  const library = libraryWith(store);
  const state: { current: IdeState } = { current: createIdeState(library) };
  const dispatch = vi.fn((action: IdeAction): void => {
    state.current = ideReducer(state.current, action);
  });
  const now = (): IdeCommands => ideCommands(state.current, dispatch, library, shell);
  return { now, dispatch, store, shell };
}

describe('PyBotIDE commands', () => {
  it('an edit applies the text to the open script and saves that script as a source patch', () => {
    const { now, dispatch, store } = harness();
    now().edit('y = 2\n');
    expect(dispatch).toHaveBeenCalledWith({ type: 'edited', source: 'y = 2\n' });
    expect(store.update).toHaveBeenCalledWith('a', { source: 'y = 2\n' });
  });

  it('selecting a script only changes which one is open; nothing is written', () => {
    const { now, dispatch, store } = harness();
    now().select('b');
    expect(dispatch).toHaveBeenCalledWith({ type: 'selected', id: 'b' });
    expect(store.update).not.toHaveBeenCalled();
    expect(store.create).not.toHaveBeenCalled();
  });

  it('a new script starts from the starter text, is numbered after the library, and is stored', () => {
    const { now, store, dispatch } = harness();
    now().newScript();
    const added = record('new-id', 'Script 3', STARTER_SOURCE, 3);
    expect(dispatch).toHaveBeenCalledWith({ type: 'added', record: added });
    expect(store.create).toHaveBeenCalledWith(added);
  });

  it('export downloads the open script under its file name and text', () => {
    const { now, shell } = harness();
    now().exportScript();
    expect(shell.download).toHaveBeenCalledWith('mining.py', STARTER_SOURCE);
  });

  it('confirming a rename saves the cleaned draft as the name of the open script', () => {
    const { now, store, dispatch } = harness();
    now().openRename();
    now().draftName('  Hauling   loop ');
    now().confirmRename();
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'renamed', id: 'a', name: 'Hauling loop' });
    expect(store.update).toHaveBeenCalledWith('a', { name: 'Hauling loop' });
  });

  it('confirming without a rename dialog open does nothing', () => {
    const { now, dispatch, store } = harness();
    now().confirmRename();
    expect(dispatch).not.toHaveBeenCalled();
    expect(store.update).not.toHaveBeenCalled();
  });

  it('a pasted script that passes the import rules is added under the pasted name', () => {
    const { now, dispatch, store } = harness();
    const text = 'def main():\n    return 2\n';
    now().importPaste(text);
    const added = record('new-id', 'Pasted script', text, 3);
    expect(dispatch).toHaveBeenCalledWith({ type: 'added', record: added });
    expect(store.create).toHaveBeenCalledWith(added);
  });

  it('a pasted text that is not a script stays a problem in the import dialog and is not stored', () => {
    const { now, dispatch, store } = harness();
    now().importPaste('\u0000');
    expect(dispatch).toHaveBeenCalledWith({
      type: 'importProblem',
      message: 'This file is not text, so it cannot be a script.',
    });
    expect(store.create).not.toHaveBeenCalled();
  });

  it('an imported file is named from its file name', async () => {
    const text = 'def main():\n    return 3\n';
    const shell = shellWith({ readText: vi.fn(() => Promise.resolve(text)) });
    const { now, dispatch } = harness(storeWith(), shell);
    now().importFile(new File([text], 'extra_loop.py'));
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledWith({
        type: 'added',
        record: record('new-id', 'extra loop', text, 3),
      });
    });
  });

  it('a file that cannot be read becomes a problem in the import dialog', async () => {
    const shell = shellWith({ readText: vi.fn(() => Promise.reject(new Error('denied'))) });
    const { now, dispatch } = harness(storeWith(), shell);
    now().importFile(new File([''], 'locked.py'));
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledWith({
        type: 'importProblem',
        message: 'That file could not be read.',
      });
    });
  });

  it('a write that fails becomes a notice, so the player knows the copy may be lost', async () => {
    const store = storeWith({ update: vi.fn(() => Promise.reject(new Error('quota'))) });
    const { now, dispatch } = harness(store);
    now().edit('y = 2\n');
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledWith({
        type: 'noticed',
        message: 'This script could not be saved. Export it to keep a copy.',
      });
    });
  });

  it('dialog and notice commands send their own actions', () => {
    const { now, dispatch } = harness();
    now().openImport();
    now().closeDialog();
    now().dismissNotices();
    expect(dispatch.mock.calls.map(([action]) => action.type)).toEqual([
      'dialogOpened',
      'dialogClosed',
      'noticesCleared',
    ]);
  });

  it('forks a new seed, runs Trial run and Step, and copies fault dump to clipboard', async () => {
    const shell = shellWith();
    const { now, dispatch } = harness(storeWith(), shell);
    now().draftSeed('42');
    now().applyNewSeed();
    now().edit('from pybot.commands import warp\ndef main():\n    return warp()\n');
    now().trialRun();
    now().stepRun();
    now().copyFaultDump();
    await vi.waitFor(() => {
      expect(shell.copyText).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenCalledWith({
        type: 'noticed',
        message: 'Fault dump copied to clipboard.',
      });
    });
  });

  it('reports invalid fork save JSON and missing local save inside the dialog', async () => {
    const { now, dispatch } = harness();
    now().openForkSave();
    now().forkSavePaste('{not-valid');
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'forkSaveProblem',
      message: 'That is not a valid game save JSON.',
    });
    now().forkLocalSave();
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenLastCalledWith({
        type: 'forkSaveProblem',
        message: 'No saved game was found in this browser.',
      });
    });
  });

  it('toggles whitespace, selects bottom tab, checks now and resets session', () => {
    const { now, dispatch } = harness();
    now().toggleWhitespace();
    now().selectBottomTab('reference');
    now().checkNow();
    now().resetSession();
    expect(dispatch.mock.calls.map(([action]) => action.type)).toEqual([
      'whitespaceToggled',
      'bottomTabSelected',
      'checkedNow',
      'sessionForked',
    ]);
  });

  it('drives debug run, pause, step into, next step, frame selection, StarBot chat, and log filters', () => {
    const { now, dispatch } = harness();
    now().edit(
      [
        'from pybot.debug import breakpoint',
        'def helper(v):',
        '    out = v + 1',
        '    breakpoint()',
        '    return out',
        'def main():',
        '    x = helper(3)',
        '    return None',
        '',
      ].join('\n')
    );
    now().debugRun();
    now().selectDebugFrame(0);
    now().debugNextStep();
    now().debugStepInto();
    now().debugRun();
    now().debugPause();

    now().draftChat('market');
    now().sendChat();
    now().draftChat('buy 1 recon probe');
    now().sendChat();
    now().confirmChat();
    now().draftChat('buy 1 recon probe');
    now().sendChat();
    now().cancelChat();

    now().selectLogFilter('pythonvm');
    now().clearLogs();

    const types = dispatch.mock.calls.map(([action]) => action.type);
    expect(types).toContain('debugUpdated');
    expect(types).toContain('debugFrameSelected');
    expect(types).toContain('chatSubmitted');
    expect(types).toContain('chatResolved');
    expect(types).toContain('logFilterSelected');
    expect(types).toContain('logsCleared');
  });
});
