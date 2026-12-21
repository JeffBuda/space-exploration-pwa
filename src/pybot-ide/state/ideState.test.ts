import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED, LANGUAGE_VERSION, type ScriptRecord } from '../library/schema';
import type { OpenedLibrary } from '../library/scriptStore';
import { STARTER_SOURCE } from '../samples/starter';
import { activeScript, createIdeState, ideReducer, type IdeState, nextOrder } from './ideState';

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

  it('supports seed drafting, session fork, whitespace toggle, bottom tab, and fork save dialog errors', () => {
    const initial = start();
    expect(initial.seed).toBe('1234');
    expect(initial.showWhitespace).toBe(false);
    expect(initial.bottomTab).toBe('problems');

    const drafted = ideReducer(initial, { type: 'seedDrafted', draft: '7777' });
    expect(drafted.seedDraft).toBe('7777');

    const toggled = ideReducer(drafted, { type: 'whitespaceToggled' });
    expect(toggled.showWhitespace).toBe(true);

    const tabbed = ideReducer(toggled, { type: 'bottomTabSelected', tab: 'reference' });
    expect(tabbed.bottomTab).toBe('reference');

    const forkOpen = ideReducer(tabbed, { type: 'dialogOpened', kind: 'forkSave' });
    expect(forkOpen.dialog).toEqual({ kind: 'forkSave', problem: null });

    const forkErr = ideReducer(forkOpen, { type: 'forkSaveProblem', message: 'bad save' });
    expect(forkErr.dialog).toEqual({ kind: 'forkSave', problem: 'bad save' });

    const forked = ideReducer(forkErr, {
      type: 'sessionForked',
      seed: '7777',
      gameState: initial.gameState,
      notice: 'Forked',
    });
    expect(forked.seed).toBe('7777');
    expect(forked.dialog).toBeNull();
    expect(forked.notices).toContain('Forked');
  });
});
