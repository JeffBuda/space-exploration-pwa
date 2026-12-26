import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary } from '../library/scriptStore';
import { runTrial } from '../sim/session';
import { STARTER_SOURCE } from '../samples/starter';
import {
  activeScript,
  createIdeState,
  ideReducer,
  isDirty,
  type IdeAction,
  type IdeState,
  MAX_GAME_LOG,
  nextOrder,
} from './ideState';

const record = (id: string, name: string, source = STARTER_SOURCE, order = 1): ScriptRecord => ({
  id,
  name,
  source,
  order,
  languageVersion: LANGUAGE_VERSION,
  seed: DEFAULT_SEED,
  lastMemory: {},
});

const opened = (
  scripts: readonly ScriptRecord[],
  notices: readonly string[] = []
): OpenedLibrary => ({
  store: { create: () => Promise.resolve(), update: () => Promise.resolve() },
  scripts,
  persistent: true,
  notices,
});

const start = (): IdeState =>
  createIdeState(opened([record('a', 'Mining'), record('b', 'Trade', 'x = 1\n', 2)]));

describe('PyBot IDE state', () => {
  it('opens on the first script, with its Check problems and the library notices', () => {
    const state = createIdeState(
      opened([record('a', 'Mining'), record('b', 'Trade', 'x = 1\n', 2)], ['one refused'])
    );
    expect(state.activeId).toBe('a');
    expect(state.revision).toBe(0);
    expect(state.dialog).toBeNull();
    expect(state.notices).toEqual(['one refused']);
    expect(state.scripts.map((entry) => entry.problems.length)).toEqual([0, 1]);
  });

  it('shows a library that is not kept between visits as not persistent', () => {
    const state = createIdeState({ ...opened([record('a', 'Mining')]), persistent: false });
    expect(state.persistent).toBe(false);
  });

  it('edited replaces the active script text and keeps the revision, because CodeMirror already shows the text', () => {
    const next = ideReducer(start(), { type: 'edited', source: 'y = 2\n' });
    expect(activeScript(next)?.record.source).toBe('y = 2\n');
    expect(next.revision).toBe(0);
  });

  it('edited recounts the Check problems of the script it changed', () => {
    const next = ideReducer(start(), { type: 'edited', source: 'x = \n' });
    expect(activeScript(next)?.problems.length).toBeGreaterThan(0);
  });

  it('edited with the same text returns the same state object', () => {
    const state = start();
    expect(ideReducer(state, { type: 'edited', source: STARTER_SOURCE })).toBe(state);
  });

  it('selected switches to another script and bumps the revision so the editor remounts with it', () => {
    const next = ideReducer(start(), { type: 'selected', id: 'b' });
    expect(next.activeId).toBe('b');
    expect(next.revision).toBe(1);
    expect(activeScript(next)?.record.name).toBe('Trade');
  });

  it('selecting the script already open, or an unknown id, changes nothing', () => {
    const state = start();
    expect(ideReducer(state, { type: 'selected', id: 'a' })).toBe(state);
    expect(ideReducer(state, { type: 'selected', id: 'zzz' })).toBe(state);
  });

  it('added appends the script, makes it active, bumps the revision and closes any dialog', () => {
    const withDialog = ideReducer(start(), { type: 'dialogOpened', kind: 'import' });
    const next = ideReducer(withDialog, { type: 'added', record: record('c', 'New', 'z = 3\n') });
    expect(next.scripts.map((entry) => entry.record.id)).toEqual(['a', 'b', 'c']);
    expect(next.activeId).toBe('c');
    expect(next.revision).toBe(1);
    expect(next.dialog).toBeNull();
  });

  it('renamed changes only the name of the script it names', () => {
    const next = ideReducer(start(), { type: 'renamed', id: 'b', name: 'Renamed' });
    expect(next.scripts.map((entry) => entry.record.name)).toEqual(['Mining', 'Renamed']);
    expect(next.scripts[1]?.record.source).toBe('x = 1\n');
    expect(next.dialog).toBeNull();
  });

  it('opening the rename dialog drafts the active name, and typing replaces the draft', () => {
    const open = ideReducer(start(), { type: 'dialogOpened', kind: 'rename' });
    expect(open.dialog).toEqual({ kind: 'rename', draft: 'Mining' });
    const typed = ideReducer(open, { type: 'renameDrafted', draft: 'Hauling' });
    expect(typed.dialog).toEqual({ kind: 'rename', draft: 'Hauling' });
  });

  it('a draft only changes the rename dialog, and closing removes the dialog', () => {
    const importing = ideReducer(start(), { type: 'dialogOpened', kind: 'import' });
    expect(importing.dialog).toEqual({ kind: 'import', problem: null });
    expect(ideReducer(importing, { type: 'renameDrafted', draft: 'x' })).toBe(importing);
    expect(ideReducer(importing, { type: 'dialogClosed' }).dialog).toBeNull();
  });

  it('an import problem shows inside the open import dialog, and is a notice when no import is open', () => {
    const importing = ideReducer(start(), { type: 'dialogOpened', kind: 'import' });
    const refused = ideReducer(importing, { type: 'importProblem', message: 'not text' });
    expect(refused.dialog).toEqual({ kind: 'import', problem: 'not text' });
    expect(refused.notices).toEqual([]);
    const closed = ideReducer(start(), { type: 'importProblem', message: 'late' });
    expect(closed.dialog).toBeNull();
    expect(closed.notices).toEqual(['late']);
  });

  it('noticed adds a message, and noticesCleared removes them all', () => {
    const noticed = ideReducer(ideReducer(start(), { type: 'noticed', message: 'first' }), {
      type: 'noticed',
      message: 'second',
    });
    expect(noticed.notices).toEqual(['first', 'second']);
    expect(ideReducer(noticed, { type: 'noticesCleared' }).notices).toEqual([]);
  });

  it('nextOrder places a new script after the highest order already in the library', () => {
    expect(nextOrder(start())).toBe(3);
    expect(nextOrder(createIdeState(opened([])))).toBe(1);
  });

  it('activeScript is undefined when the active id names no script', () => {
    expect(activeScript({ ...start(), activeId: 'gone' })).toBeUndefined();
  });

  it('supports seed drafting, session fork, whitespace toggle, reference toggle, and fork save dialog errors', () => {
    const initial = start();
    expect(initial.seed).toBe('1234');
    expect(initial.showWhitespace).toBe(false);
    expect(initial.referenceOpen).toBe(false);

    const drafted = ideReducer(initial, { type: 'seedDrafted', draft: '7777' });
    expect(drafted.seedDraft).toBe('7777');

    const toggled = ideReducer(drafted, { type: 'whitespaceToggled' });
    expect(toggled.showWhitespace).toBe(true);

    const tabbed = ideReducer(toggled, { type: 'referenceToggled' });
    expect(tabbed.referenceOpen).toBe(true);

    const forkOpen = ideReducer(tabbed, { type: 'dialogOpened', kind: 'forkSave' });
    expect(forkOpen.dialog).toEqual({ kind: 'forkSave', problem: null });

    const forkErr = ideReducer(forkOpen, { type: 'forkSaveProblem', message: 'bad save' });
    expect(forkErr.dialog).toEqual({ kind: 'forkSave', problem: 'bad save' });

    const forked = ideReducer(forkErr, {
      type: 'sessionForked',
      seed: '7777',
      gameState: initial.gameState,
      origin: 'save',
      notice: 'Forked',
    });
    expect(forked.seed).toBe('7777');
    expect(forked.dialog).toBeNull();
    expect(forked.notices).toContain('Forked');
    expect(forked.origin).toBe('save');
    expect(forked.baseState).toBe(initial.gameState);
  });

  it('opens one tab; selecting a closed script opens it in front, and the same script again changes nothing', () => {
    const initial = start();
    expect(initial.openIds).toEqual(['a']);
    const opened = ideReducer(initial, { type: 'selected', id: 'b' });
    expect(opened.openIds).toEqual(['a', 'b']);
    expect(opened.activeId).toBe('b');
    expect(ideReducer(opened, { type: 'selected', id: 'b' })).toBe(opened);
    expect(ideReducer(opened, { type: 'selected', id: 'nope' })).toBe(opened);
  });

  it('an edit makes the script dirty and a save makes it clean', () => {
    const edited = ideReducer(start(), { type: 'edited', source: 'y = 2\n' });
    const entry = activeScript(edited);
    expect(entry !== undefined && isDirty(entry)).toBe(true);
    const saved = ideReducer(edited, { type: 'saved', id: 'a', source: 'y = 2\n' });
    const clean = activeScript(saved);
    expect(clean !== undefined && isDirty(clean)).toBe(false);
  });

  it('closing a clean tab closes it at once; the left neighbour takes over, else the next', () => {
    const both = ideReducer(start(), { type: 'selected', id: 'b' });
    const closedFront = ideReducer(both, { type: 'closeTabAsked', id: 'b' });
    expect(closedFront.openIds).toEqual(['a']);
    expect(closedFront.activeId).toBe('a');
    const first = ideReducer({ ...both, activeId: 'a' }, { type: 'closeTabAsked', id: 'a' });
    expect(first.activeId).toBe('b');
    const none = ideReducer(closedFront, { type: 'closeTabAsked', id: 'a' });
    expect(none.openIds).toEqual([]);
    expect(none.activeId).toBe('');
  });

  it('closing a background tab leaves the front tab and the editor alone', () => {
    const both = ideReducer(start(), { type: 'selected', id: 'b' });
    const closed = ideReducer(both, { type: 'closeTabAsked', id: 'a' });
    expect(closed.activeId).toBe('b');
    expect(closed.revision).toBe(both.revision);
  });

  it('closing a dirty tab asks first; discarding restores the saved text', () => {
    const edited = ideReducer(start(), { type: 'edited', source: 'y = 2\n' });
    const asked = ideReducer(edited, { type: 'closeTabAsked', id: 'a' });
    expect(asked.dialog).toEqual({ kind: 'closeTab', id: 'a' });
    expect(asked.openIds).toEqual(['a']);
    const discarded = ideReducer(asked, { type: 'tabClosed', id: 'a', discard: true });
    expect(discarded.dialog).toBeNull();
    expect(discarded.openIds).toEqual([]);
    expect(discarded.scripts[0]?.record.source).toBe(STARTER_SOURCE);
  });

  it('closing a tab that is not open, or a script that does not exist, only clears the dialog', () => {
    const initial = start();
    expect(ideReducer(initial, { type: 'tabClosed', id: 'b', discard: false }).openIds).toEqual([
      'a',
    ]);
    expect(ideReducer(initial, { type: 'closeTabAsked', id: 'nope' }).openIds).toEqual(['a']);
  });

  it('a new script opens in a tab', () => {
    const added = ideReducer(start(), {
      type: 'added',
      record: record('c', 'Script 3', 'x = 3\n', 3),
    });
    expect(added.openIds).toEqual(['a', 'c']);
    expect(added.activeId).toBe('c');
  });

  it('a session fork becomes the base the game resets to, and it clears the game log', () => {
    const initial = start();
    const logged = ideReducer(initial, {
      type: 'stepCompleted',
      result: stepResult(initial, 3),
    });
    expect(logged.gameLog).toHaveLength(3);
    const forked = ideReducer(logged, {
      type: 'sessionForked',
      seed: 's',
      gameState: initial.gameState,
    });
    expect(forked.origin).toBe('seed');
    expect(forked.gameLog).toEqual([]);
    expect(forked.baseState).toBe(initial.gameState);
  });

  it('keeps each Trial run and Step with its trace, and a session fork forgets them', () => {
    const initial = start();
    const trace = [{ seq: 1, line: 1, col: 1, kind: 'Assign', cost: 1, total: 1 }];
    const tried = ideReducer(initial, {
      type: 'trialCompleted',
      outcome: runTrial('def main():\n    return None\n', initial.gameState, initial.pybot),
    });
    expect(tried.vmRuns.map((run) => run.mode)).toEqual(['trial']);
    const stepped = ideReducer(tried, {
      type: 'stepCompleted',
      result: { ...stepResult(initial, 0), status: 'ok', trace },
    });
    expect(stepped.vmRuns.map((run) => run.mode)).toEqual(['trial', 'step']);
    const forked = ideReducer(stepped, {
      type: 'sessionForked',
      seed: 's',
      gameState: initial.gameState,
    });
    expect(forked.vmRuns).toEqual([]);
  });

  it('keeps only the newest game log entries', () => {
    const initial = start();
    const flooded = ideReducer(initial, {
      type: 'stepCompleted',
      result: stepResult(initial, MAX_GAME_LOG + 25),
    });
    expect(flooded.gameLog).toHaveLength(MAX_GAME_LOG);
  });
});

function stepResult(
  state: IdeState,
  entries: number
): Extract<IdeAction, { type: 'stepCompleted' }>['result'] {
  return {
    status: 'idle',
    state: state.gameState,
    pybot: state.pybot,
    commandText: 'None',
    plannedActions: [],
    consoleLines: [],
    usage: null,
    lastCommands: [],
    fault: null,
    diagnostics: [],
    trace: [],
    log: Array.from({ length: entries }, (_, index) => ({
      timestampMs: index,
      fromPhase: 'SPACEPORT_WELCOME',
      toPhase: 'SPACEPORT_WELCOME',
      stateDiff: {},
      action: { type: 'ENTER_MARKET' },
    })),
  };
}
