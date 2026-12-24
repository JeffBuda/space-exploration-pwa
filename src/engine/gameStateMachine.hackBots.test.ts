import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { HackBotRecord } from './hackBotTypes';
import { createSeededHackBot } from './hackBotTemplates';

const LABEL = 'ACCT-ABC-904';
const VALID_SCRIPT = 'def on_tick(ctx, mem):\n    pass';

function seedState(): GameState {
  return { ...createInitialGameState('hack-bots-seed'), elapsedSeconds: 12 };
}

function bot(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      currentNodeId: 'sol-earth-port',
      homePortId: 'sol-earth-port',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: LABEL,
      batchQty: 5,
    }),
    hijacked: true,
    ...overrides,
  };
}

describe('Comms → Notes reducer actions', () => {
  it('creates notes stamped with the run clock and never overwrites one', () => {
    let state = gameReducer(seedState(), { type: 'NOTE_CREATE', payload: { title: 'a', body: 'x' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b', body: 'y' } });

    expect(state.notesDocs.map((note) => note.title)).toEqual(['a', 'b']);
    expect(state.notesDocs[0]?.createdAtMs).toBe(12_000);
  });

  it('keeps note ids unique after a delete and a later create', () => {
    let state = gameReducer(seedState(), { type: 'NOTE_CREATE', payload: { title: 'a' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b' } });
    const [first] = state.notesDocs;
    state = gameReducer(state, { type: 'NOTE_DELETE', payload: { id: first?.id ?? '' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'c' } });

    const ids = state.notesDocs.map((note) => note.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('updates only the targeted note', () => {
    let state = gameReducer(seedState(), { type: 'NOTE_CREATE', payload: { title: 'a' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b' } });
    const [, second] = state.notesDocs;
    state = gameReducer(state, {
      type: 'NOTE_UPDATE',
      payload: { id: state.notesDocs[0]?.id ?? '', patch: { body: 'edited' } },
    });

    expect(state.notesDocs[0]?.body).toBe('edited');
    expect(state.notesDocs[1]).toEqual(second);
  });
});

describe('hacked bot reducer actions', () => {
  it('arms a valid script on the bot', () => {
    const state = { ...seedState(), hackBots: [bot()] };
    const next = gameReducer(state, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source: VALID_SCRIPT, isRestoredDefault: false },
    });
    expect(next.hackBots[0]?.armedScriptSource).toBe(VALID_SCRIPT);
  });

  it('leaves the bot unchanged when the script does not validate', () => {
    const start = bot();
    const state = { ...seedState(), hackBots: [start] };
    const next = gameReducer(state, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source: '', isRestoredDefault: false },
    });
    expect(next.hackBots[0]).toEqual(start);
  });

  it('a restored default re-arms the default, clears memory and fault, and keeps the hijack', () => {
    const faulted = bot({
      armedScriptSource: VALID_SCRIPT,
      memory: { cycle: 4 },
      status: 'FAULT',
      lastFaultDump: { line: 2, trace: 't', memorySnapshot: {}, capturedAtMs: 1 },
    });
    const next = gameReducer({ ...seedState(), hackBots: [faulted] }, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source: faulted.defaultScriptSource, isRestoredDefault: true },
    });
    const restored = next.hackBots[0];

    expect(restored?.armedScriptSource).toBe(faulted.defaultScriptSource);
    expect(restored?.memory).toEqual({});
    expect(restored?.status).toBe('ACTIVE');
    expect(restored?.hijacked).toBe(true);
  });

  it('copies the live editor buffer to a new note with the fault dump when faulted', () => {
    const faulted = bot({
      status: 'FAULT',
      lastFaultDump: { line: 3, trace: 'Traceback line 3', memorySnapshot: { held: 2 }, capturedAtMs: 1 },
    });
    const next = gameReducer({ ...seedState(), hackBots: [faulted] }, {
      type: 'HACK_BOT_COPY_TO_NOTE',
      payload: { botId: 'bot-1', currentEditorSource: 'unsaved edit' },
    });
    const note = next.notesDocs[0];

    expect(note?.sourceBotId).toBe('bot-1');
    expect(note?.hasFaultDump).toBe(true);
    expect(note?.body.startsWith('unsaved edit')).toBe(true);
    expect(note?.body).toContain('Traceback line 3');
    expect(note?.body).toContain('"held": 2');
  });

  it('copies an active bot without a fault dump', () => {
    const next = gameReducer({ ...seedState(), hackBots: [bot()] }, {
      type: 'HACK_BOT_COPY_TO_NOTE',
      payload: { botId: 'bot-1', currentEditorSource: 'print' },
    });
    expect(next.notesDocs[0]?.hasFaultDump).toBe(false);
    expect(next.notesDocs[0]?.body).toBe('print');
  });

  it('ignores a copy for a bot that does not exist', () => {
    const state = seedState();
    const next = gameReducer(state, {
      type: 'HACK_BOT_COPY_TO_NOTE',
      payload: { botId: 'nobody', currentEditorSource: 'x' },
    });
    expect(next.notesDocs).toEqual([]);
  });
});
