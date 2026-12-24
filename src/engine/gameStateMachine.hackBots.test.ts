import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { HackBotRecord } from './hackBot.types';
import type { NoteDoc } from './notes.types';
import { createSeededHackBot, defaultScriptOf } from './hackBotTemplates';
import { handleHackBotBreach } from './gameStateMachine.hackBots';
import { HACK_BREACH_COST_CREDITS, rollHackBreach } from './hackBreach';

const LABEL = 'ACCT-ABC-904';
const VALID_SCRIPT = 'def on_tick(ctx, mem):\n    pass';

function seedState(): GameState {
  return { ...createInitialGameState('hack-bots-seed'), elapsedSeconds: 12 };
}

function notesOf(state: GameState): readonly NoteDoc[] {
  return state.notesDocs ?? [];
}

function botsOf(state: GameState): readonly HackBotRecord[] {
  return state.hackBots ?? [];
}

function bot(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter Bot',
      archetype: 'arbitrage',
      route: ['sol-earth-port', 'alpha-ring-port'],
      phaseSeconds: 0,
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
    let state = gameReducer(seedState(), {
      type: 'NOTE_CREATE',
      payload: { title: 'a', body: 'x' },
    });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b', body: 'y' } });

    expect(notesOf(state).map((note) => note.title)).toEqual(['a', 'b']);
    expect(notesOf(state)[0]?.createdAtMs).toBe(12_000);
  });

  it('keeps note ids unique after a delete and a later create', () => {
    let state = gameReducer(seedState(), { type: 'NOTE_CREATE', payload: { title: 'a' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b' } });
    const [first] = notesOf(state);
    state = gameReducer(state, { type: 'NOTE_DELETE', payload: { id: first?.id ?? '' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'c' } });

    const ids = notesOf(state).map((note) => note.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('updates only the targeted note', () => {
    let state = gameReducer(seedState(), { type: 'NOTE_CREATE', payload: { title: 'a' } });
    state = gameReducer(state, { type: 'NOTE_CREATE', payload: { title: 'b' } });
    const [, second] = notesOf(state);
    state = gameReducer(state, {
      type: 'NOTE_UPDATE',
      payload: { id: notesOf(state)[0]?.id ?? '', patch: { body: 'edited' } },
    });

    expect(notesOf(state)[0]?.body).toBe('edited');
    expect(notesOf(state)[1]).toEqual(second);
  });
});

describe('hacked bot reducer actions', () => {
  it('arms a valid script on the bot', () => {
    const state = { ...seedState(), hackBots: [bot()] };
    const next = gameReducer(state, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source: VALID_SCRIPT, isRestoredDefault: false },
    });
    expect(botsOf(next)[0]?.armedScriptSource).toBe(VALID_SCRIPT);
  });

  it('leaves the bot unchanged when the script does not validate', () => {
    const start = bot();
    const state = { ...seedState(), hackBots: [start] };
    const next = gameReducer(state, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source: '', isRestoredDefault: false },
    });
    expect(botsOf(next)[0]).toEqual(start);
  });

  it('a restored default re-arms the default, clears memory and fault, and keeps the hijack', () => {
    const faulted = bot({
      armedScriptSource: VALID_SCRIPT,
      memory: { cycle: 4 },
      status: 'FAULT',
      lastFaultDump: { line: 2, trace: 't', memorySnapshot: {}, capturedAtMs: 1 },
    });
    const next = gameReducer(
      { ...seedState(), hackBots: [faulted] },
      {
        type: 'HACK_BOT_ARM',
        payload: { botId: 'bot-1', source: defaultScriptOf(faulted), isRestoredDefault: true },
      }
    );
    const restored = botsOf(next)[0];

    expect(restored?.armedScriptSource).toBeUndefined();
    expect(restored?.memory).toEqual({});
    expect(restored?.status).toBe('ACTIVE');
    expect(restored?.hijacked).toBe(true);
  });

  it('copies the live editor buffer to a new note with the fault dump when faulted', () => {
    const faulted = bot({
      status: 'FAULT',
      lastFaultDump: {
        line: 3,
        trace: 'Traceback line 3',
        memorySnapshot: { held: 2 },
        capturedAtMs: 1,
      },
    });
    const next = gameReducer(
      { ...seedState(), hackBots: [faulted] },
      {
        type: 'HACK_BOT_COPY_TO_NOTE',
        payload: { botId: 'bot-1', currentEditorSource: 'unsaved edit' },
      }
    );
    const note = notesOf(next)[0];

    expect(note?.sourceBotId).toBe('bot-1');
    expect(note?.hasFaultDump).toBe(true);
    expect(note?.body.startsWith('unsaved edit')).toBe(true);
    expect(note?.body).toContain('Traceback line 3');
    expect(note?.body).toContain('"held": 2');
  });

  it('copies an active bot without a fault dump', () => {
    const next = gameReducer(
      { ...seedState(), hackBots: [bot()] },
      {
        type: 'HACK_BOT_COPY_TO_NOTE',
        payload: { botId: 'bot-1', currentEditorSource: 'print' },
      }
    );
    expect(notesOf(next)[0]?.hasFaultDump).toBe(false);
    expect(notesOf(next)[0]?.body).toBe('print');
  });

  it('ignores a copy for a bot that does not exist', () => {
    const state = seedState();
    const next = gameReducer(state, {
      type: 'HACK_BOT_COPY_TO_NOTE',
      payload: { botId: 'nobody', currentEditorSource: 'x' },
    });
    expect(notesOf(next)).toEqual([]);
  });
});

describe('HACK_BOT_BREACH', () => {
  const HERE = 'sol-earth-port';
  const freighter = (overrides: Partial<HackBotRecord> = {}): HackBotRecord =>
    bot({ hijacked: false, route: [HERE, 'alpha-ring-port'], phaseSeconds: 0, ...overrides });

  it('rolls the breach of the freighter here, counts the attempt and charges the breach cost', () => {
    const target = freighter();
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [target],
    };
    const next = gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
    const [after] = botsOf(next);
    expect(after?.hijacked).toBe(rollHackBreach(state, target).succeeded);
    expect(after?.breachAttempts).toBe(1);
    expect(next.credits).toBe(5000 - HACK_BREACH_COST_CREDITS);
  });

  it('records every attempt in the financial ledger with the bot named', () => {
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [freighter()],
    };
    const next = gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
    const entry = next.financialLedger.at(-1);
    expect(next.financialLedger).toHaveLength(state.financialLedger.length + 1);
    expect(entry).toMatchObject({
      kind: 'HACK_BREACH',
      deltaCredits: -HACK_BREACH_COST_CREDITS,
      balanceAfter: 5000 - HACK_BREACH_COST_CREDITS,
      systemId: HERE,
    });
    expect(entry?.description).toContain('Freighter Bot');
  });

  it('keeps the ledger balance equal to the credits after a breach', () => {
    const state: GameState = {
      ...seedState(),
      credits: 1500,
      currentLocationId: HERE,
      hackBots: [freighter()],
    };
    const next = gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
    expect(next.financialLedger.at(-1)?.balanceAfter).toBe(next.credits);
  });

  it('does not count a breach fee as earned income', () => {
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [freighter()],
    };
    const next = gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
    expect(next.totalCreditsEarned).toBe(state.totalCreditsEarned);
  });

  it('charges the attempt even when the breach misses', () => {
    const target = freighter({ breachAttempts: 0 });
    const misses = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((attempt) => ({
      ...target,
      breachAttempts: attempt,
    }));
    const missed = misses.find((bot) => !rollHackBreach(seedState(), bot).succeeded);
    expect(missed).toBeDefined();
    const state: GameState = {
      ...seedState(),
      credits: HACK_BREACH_COST_CREDITS,
      currentLocationId: HERE,
      hackBots: missed ? [missed] : [],
    };
    const next = gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
    expect(botsOf(next)[0]?.hijacked).toBe(false);
    expect(next.credits).toBe(0);
    expect(next.financialLedger.at(-1)?.description).toContain('missed');
  });

  it('does nothing when the player cannot pay the breach cost', () => {
    const state: GameState = {
      ...seedState(),
      credits: HACK_BREACH_COST_CREDITS - 1,
      currentLocationId: HERE,
      hackBots: [freighter()],
    };
    expect(gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } })).toBe(
      state
    );
  });

  it('does nothing while the ship is in transit', () => {
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      activeHop: { fromNodeId: HERE, toNodeId: 'tesla', remainingSeconds: 30, energyCost: 1 },
      hackBots: [freighter()],
    };
    expect(gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } })).toBe(
      state
    );
  });

  it('leaves a freighter elsewhere, or one already hacked, untouched', () => {
    const elsewhere: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: 'tesla',
      hackBots: [freighter()],
    };
    expect(gameReducer(elsewhere, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } })).toBe(
      elsewhere
    );
    const hacked: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [freighter({ hijacked: true })],
    };
    expect(gameReducer(hacked, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } })).toBe(
      hacked
    );
  });

  it('treats a malformed payload as a no-op', () => {
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [freighter()],
    };
    expect(handleHackBotBreach(state, null)).toBe(state);
  });
});
