import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { seededTestBot, withTestWorld } from '@/test/hackBotFixtures';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { HackBotRecord } from './hackBot.types';
import type { NoteDoc } from './notes.types';
import { defaultScriptOf } from './hackBotTemplates';
import {
  handleHackBotArm,
  handleHackBotBreach,
  handleHackBotPause,
  handleHackBotResume,
  handleHackBotSetSettlement,
} from './gameStateMachine.hackBots';
import { HACK_BREACH_COST_CREDITS, rollHackBreach } from './hackBreach';

const VALID_SCRIPT = 'def main():\n    return None';

function seedState(): GameState {
  return withTestWorld({ ...createInitialGameState('hack-bots-seed'), elapsedSeconds: 12 }, []);
}

function notesOf(state: GameState): readonly NoteDoc[] {
  return state.notesDocs ?? [];
}

function botsOf(state: GameState): readonly HackBotRecord[] {
  return state.hackBots ?? [];
}

function bot(overrides: Partial<HackBotRecord> = {}): HackBotRecord {
  return seededTestBot({ hijacked: true, ...overrides });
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
  const arm = (state: GameState, source: string, isRestoredDefault = false): GameState =>
    gameReducer(state, {
      type: 'HACK_BOT_ARM',
      payload: { botId: 'bot-1', source, isRestoredDefault },
    });

  it('arms a script on a hacked bot', () => {
    const next = arm({ ...seedState(), hackBots: [bot()] }, VALID_SCRIPT);
    expect(botsOf(next)[0]?.armedScriptSource).toBe(VALID_SCRIPT);
  });

  it('never arms a bot that has not been hacked', () => {
    const start = bot({ hijacked: false });
    const state = { ...seedState(), hackBots: [start] };
    expect(botsOf(arm(state, VALID_SCRIPT))[0]).toEqual(start);
  });

  it('leaves the bot unchanged when the script is empty or too large to arm', () => {
    const start = bot();
    const state = { ...seedState(), hackBots: [start] };
    expect(botsOf(arm(state, ''))[0]).toEqual(start);
    expect(botsOf(arm(state, 'x'.repeat(40_000)))[0]).toEqual(start);
  });

  it('a new script clears the fault and has the bot run it at once', () => {
    const faulted = bot({
      status: 'FAULT',
      nextTurnAtSeconds: 5_000,
      lastFaultDump: { line: 2, trace: 't', memorySnapshot: {}, capturedAtMs: 1 },
    });
    const next = botsOf(arm({ ...seedState(), hackBots: [faulted] }, VALID_SCRIPT))[0];
    expect(next?.status).toBe('ACTIVE');
    expect(next?.lastFaultDump).toBeUndefined();
    expect(next?.nextTurnAtSeconds).toBe(12);
  });

  it('a new script leaves a paused bot paused', () => {
    const paused = bot({ status: 'IDLE' });
    expect(botsOf(arm({ ...seedState(), hackBots: [paused] }, VALID_SCRIPT))[0]?.status).toBe(
      'IDLE'
    );
  });

  it('a restored default re-arms the default, clears memory and fault, and keeps the hijack', () => {
    const faulted = bot({
      armedScriptSource: VALID_SCRIPT,
      memory: { cycle: 4 },
      status: 'FAULT',
      lastFaultDump: { line: 2, trace: 't', memorySnapshot: {}, capturedAtMs: 1 },
    });
    const state = { ...seedState(), hackBots: [faulted] };
    const next = arm(state, defaultScriptOf(faulted, state), true);
    const restored = botsOf(next)[0];

    expect(restored?.armedScriptSource).toBeUndefined();
    expect(restored?.memory).toEqual({});
    expect(restored?.status).toBe('ACTIVE');
    expect(restored?.hijacked).toBe(true);
  });

  it('ignores an arm action with a malformed payload', () => {
    const state = { ...seedState(), hackBots: [bot()] };
    const send = (payload: unknown) => handleHackBotArm(state, payload);
    expect(send(null)).toBe(state);
    expect(send({ botId: 'bot-1' })).toBe(state);
    expect(send({ botId: 'nobody', source: VALID_SCRIPT })).toBe(state);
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
    bot({ hijacked: false, nodeId: HERE, ...overrides });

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

  it('a successful breach starts the bot on the skim settlement, a miss changes nothing', () => {
    const attempts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((attempt) =>
      freighter({ breachAttempts: attempt })
    );
    const hit = attempts.find((candidate) => rollHackBreach(seedState(), candidate).succeeded);
    const miss = attempts.find((candidate) => !rollHackBreach(seedState(), candidate).succeeded);
    const breach = (target: HackBotRecord | undefined): HackBotRecord | undefined =>
      botsOf(
        gameReducer(
          {
            ...seedState(),
            credits: 5000,
            currentLocationId: HERE,
            hackBots: target ? [target] : [],
          },
          { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } }
        )
      )[0];
    expect(breach(hit)).toMatchObject({ hijacked: true, settlement: 'skim' });
    expect(breach(miss)).toMatchObject({ hijacked: false, settlement: 'dummy' });
  });

  it('cannot breach a freighter that is flying between ports', () => {
    const flying = freighter({ leg: { toNodeId: 'alpha-ring-port', arriveAtSeconds: 900 } });
    const state: GameState = {
      ...seedState(),
      credits: 5000,
      currentLocationId: HERE,
      hackBots: [flying],
    };
    expect(gameReducer(state, { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } })).toBe(
      state
    );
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

describe('hacked bot settlement, pause and resume', () => {
  const send = (state: GameState, type: 'HACK_BOT_PAUSE' | 'HACK_BOT_RESUME'): GameState =>
    gameReducer(state, { type, payload: { botId: 'bot-1' } });
  const withBot = (overrides: Partial<HackBotRecord>): GameState => ({
    ...seedState(),
    hackBots: [bot(overrides)],
  });

  it.each(['dummy', 'skim', 'player'] as const)(
    'sets the %s settlement on a hacked bot',
    (settlement) => {
      const next = gameReducer(withBot({ settlement: settlement === 'skim' ? 'dummy' : 'skim' }), {
        type: 'HACK_BOT_SET_SETTLEMENT',
        payload: { botId: 'bot-1', settlement },
      });
      expect(botsOf(next)[0]?.settlement).toBe(settlement);
    }
  );

  it('refuses an unknown settlement, a bot not hacked, a missing bot and a bad payload', () => {
    const hackedState = withBot({ settlement: 'skim' });
    const set = (state: GameState, payload: unknown) => handleHackBotSetSettlement(state, payload);
    expect(set(hackedState, { botId: 'bot-1', settlement: 'bank' })).toBe(hackedState);
    expect(set(hackedState, { botId: 'nobody', settlement: 'player' })).toBe(hackedState);
    expect(set(hackedState, null)).toBe(hackedState);
    const locked = withBot({ hijacked: false });
    expect(botsOf(set(locked, { botId: 'bot-1', settlement: 'player' }))[0]?.settlement).toBe(
      'dummy'
    );
  });

  it('pauses a running hacked bot and resumes it to run at once', () => {
    const running = withBot({ nextTurnAtSeconds: 9_000 });
    const paused = send(running, 'HACK_BOT_PAUSE');
    expect(botsOf(paused)[0]?.status).toBe('IDLE');
    const resumed = send(paused, 'HACK_BOT_RESUME');
    expect(botsOf(resumed)[0]).toMatchObject({ status: 'ACTIVE', nextTurnAtSeconds: 12 });
  });

  it('does not pause an unhacked or faulted bot, nor resume one that is not paused', () => {
    const unhacked = withBot({ hijacked: false });
    expect(botsOf(send(unhacked, 'HACK_BOT_PAUSE'))[0]?.status).toBe('ACTIVE');
    const faulted = withBot({ status: 'FAULT' });
    expect(botsOf(send(faulted, 'HACK_BOT_PAUSE'))[0]?.status).toBe('FAULT');
    expect(botsOf(send(faulted, 'HACK_BOT_RESUME'))[0]?.status).toBe('FAULT');
    const running = withBot({});
    expect(botsOf(send(running, 'HACK_BOT_RESUME'))[0]).toEqual(botsOf(running)[0]);
  });

  it('ignores pause and resume for a bot that is not there or a bad payload', () => {
    const state = withBot({});
    expect(handleHackBotPause(state, { botId: 'nobody' })).toBe(state);
    expect(handleHackBotPause(state, null)).toBe(state);
    expect(handleHackBotResume(state, 7)).toBe(state);
  });
});
