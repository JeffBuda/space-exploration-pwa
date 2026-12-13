import { describe, expect, it } from 'vitest';
import { MINIGAME } from './constants';
import { createInitialGameState } from './gameStateMachine';
import { recordAttempt } from './gameStateMachine.minigames';
import type { GameState } from './gameStateMachine.types';
import { MINIGAME_DEFS } from '@/minigames';
import { jammerConfigFor } from '@/minigames/signal-jammer/config';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';

const ack = (state: GameState): GameState =>
  gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

const hop = (from: string, to: string) => ({
  fromNodeId: from,
  toNodeId: to,
  remainingSeconds: 60,
  energyCost: 5,
});

function ambushed(seed: string, from = 'a', to = 'b'): GameState {
  const base = createInitialGameState(seed);
  return gameReducer(deepFreeze({ ...base, gamePhase: 'IN_TRANSIT', activeHop: hop(from, to) }), {
    type: 'TRIGGER_PIRATE_AMBUSH',
  });
}

describe('minigame session', () => {
  it('burns an attempt on entry and keys the run to seed, lane and attempt', () => {
    const first = ambushed('s1');
    expect(first.minigames.active).toEqual({
      kind: 'SIGNAL_JAMMER',
      key: 's1::SIGNAL_JAMMER::a>b::1',
      attempt: 1,
      context: 'a>b',
      subject: 'a>b',
      params: {
        tolerancePercent: 10,
        durationSeconds: 10,
        frequencyStepTenths: 1,
        amplitudeStepPercent: 2,
        frequencyTargetMaxTenths: 65,
        amplitudeTargetMaxPercent: 90,
        assistThresholdPercent: 50,
      },
      traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
    });
    expect(first.minigames.attempts).toEqual({ 'SIGNAL_JAMMER::a>b': 1 });
  });

  it('judges a run under the params it started with, not the live defaults', () => {
    const live = ambushed('s1');
    const key = live.minigames.active?.key ?? '';
    const { wave } = jammerConfigFor(key);
    const nearMiss = {
      steps: 60,
      events: [{ step: 0, input: [wave.frequencyTenths + 3, wave.amplitudePercent + 2] }],
    };
    const submit = (params?: Record<string, number>) => {
      const active = live.minigames.active;
      const state = active
        ? { ...live, minigames: { ...live.minigames, active: { ...active, params } } }
        : live;
      return ack(gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log: nearMiss } }));
    };
    expect(submit({ tolerancePercent: 50 }).gamePhase).toBe('IN_TRANSIT');
    expect(submit({ tolerancePercent: 1 }).gamePhase).toBe('PIRATE_LOSS');
    expect(submit(undefined).gamePhase).toBe(submit({ tolerancePercent: 10 }).gamePhase);
  });

  it('a retry of the same lane is a new attempt with a new key and carrier', () => {
    const first = ambushed('s1');
    const lost = ack(gameReducer(first, { type: 'PIRATE_BREACH' }));
    const again = gameReducer(
      { ...lost, gamePhase: 'IN_TRANSIT', ambushTriggeredThisLeg: false },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    expect(again.minigames.active?.attempt).toBe(2);
    expect(again.minigames.active?.key).not.toBe(first.minigames.active?.key);
    expect(again.minigames.attempts).toEqual({ 'SIGNAL_JAMMER::a>b': 2 });
  });

  it('keeps one counter per lane, so the record is bounded by the number of lanes', () => {
    const ab = ambushed('s1');
    const cd = gameReducer(
      { ...ab, gamePhase: 'IN_TRANSIT', activeHop: hop('c', 'd'), ambushTriggeredThisLeg: false },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    expect(Object.keys(cd.minigames.attempts).sort()).toEqual([
      'SIGNAL_JAMMER::a>b',
      'SIGNAL_JAMMER::c>d',
    ]);
  });

  it('the oracle log wins and clears the active run; a replay of a forged log cannot', () => {
    const state = ambushed('s2');
    const { active } = state.minigames;
    if (!active) throw new Error('no active run');
    const held = gameReducer(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key) },
    });
    expect(held.gamePhase).toBe('MINIGAME');
    const won = ack(held);
    expect(won.gamePhase).toBe('IN_TRANSIT');
    expect(won.minigames.active).toBeNull();
    const forged = ack(
      gameReducer(state, {
        type: 'MINIGAME_SUBMIT',
        payload: { log: { steps: 5, events: [{ step: 0, input: [10, 200] }] } },
      })
    );
    expect(forged.gamePhase).toBe('PIRATE_LOSS');
  });

  it('a submit after the run is settled is inert', () => {
    const state = ambushed('s3');
    const { active } = state.minigames;
    if (!active) throw new Error('no active run');
    const log = MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key);
    const won = ack(gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log } }));
    expect(gameReducer(won, { type: 'MINIGAME_SUBMIT', payload: { log } })).toBe(won);
    expect(gameReducer(won, { type: 'MINIGAME_ASSIST' })).toBe(won);
  });

  it('the assist records its roll and settles like the roll says', () => {
    const state = ambushed('s4');
    const { active } = state.minigames;
    if (!active) throw new Error('no active run');
    const roll = MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(active.key);
    const held = gameReducer(state, { type: 'MINIGAME_ASSIST' });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(held.minigames.lastAssist).toEqual(roll);
    const after = ack(held);
    expect(after.minigames.lastAssist).toEqual(roll);
    expect(after.gamePhase).toBe(roll.succeeded ? 'IN_TRANSIT' : 'PIRATE_LOSS');
  });

  it('entering the next minigame clears the previous assist roll', () => {
    const state = ambushed('s5');
    const lost = ack(
      gameReducer(
        {
          ...state,
          minigames: {
            ...state.minigames,
            lastAssist: { roll: 3, threshold: 50, succeeded: false },
          },
        },
        { type: 'PIRATE_BREACH' }
      )
    );
    const again = gameReducer(
      { ...lost, gamePhase: 'IN_TRANSIT', ambushTriggeredThisLeg: false },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    expect(again.minigames.lastAssist).toBeNull();
  });
});

describe('the attempt counters of a long save', () => {
  const counters = (count: number): Record<string, number> =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => [`SIGNAL_JAMMER::lane${String(i)}`, 1])
    );

  it('keep every counter while the save is small', () => {
    const next = recordAttempt(counters(3), 'SIGNAL_JAMMER::lane9', 1);
    expect(Object.keys(next)).toEqual([
      'SIGNAL_JAMMER::lane0',
      'SIGNAL_JAMMER::lane1',
      'SIGNAL_JAMMER::lane2',
      'SIGNAL_JAMMER::lane9',
    ]);
  });

  it('drop the least recently played ones past the cap', () => {
    const full = counters(MINIGAME.MAX_ATTEMPT_COUNTERS);
    const next = recordAttempt(full, 'SIGNAL_JAMMER::fresh', 1);
    expect(Object.keys(next)).toHaveLength(MINIGAME.MAX_ATTEMPT_COUNTERS);
    expect(next).not.toHaveProperty('SIGNAL_JAMMER::lane0');
    expect(next).toHaveProperty('SIGNAL_JAMMER::lane1');
    expect(Object.keys(next).at(-1)).toBe('SIGNAL_JAMMER::fresh');
  });

  it('count a context played again as the newest, so a busy lane is never the one dropped', () => {
    const full = counters(MINIGAME.MAX_ATTEMPT_COUNTERS);
    const replayed = recordAttempt(full, 'SIGNAL_JAMMER::lane0', 2);
    const next = recordAttempt(replayed, 'SIGNAL_JAMMER::fresh', 1);
    expect(next['SIGNAL_JAMMER::lane0']).toBe(2);
    expect(next).not.toHaveProperty('SIGNAL_JAMMER::lane1');
  });

  it('stay bounded across many real entries, and a dropped lane restarts at attempt 1', () => {
    const lanes = MINIGAME.MAX_ATTEMPT_COUNTERS + 5;
    const state = Array.from({ length: lanes }).reduce<GameState>(
      (current, _, i) => ambushedFrom(current, `from${String(i)}`),
      createInitialGameState('s-long')
    );
    expect(Object.keys(state.minigames.attempts)).toHaveLength(MINIGAME.MAX_ATTEMPT_COUNTERS);
    const again = ambushedFrom(state, 'from0');
    expect(again.minigames.active?.attempt).toBe(1);
  });
});

function ambushedFrom(state: GameState, from: string): GameState {
  const flying = {
    ...state,
    gamePhase: 'IN_TRANSIT' as const,
    activeHop: hop(from, 'z'),
    ambushTriggeredThisLeg: false,
    minigames: { ...state.minigames, active: null },
  };
  return gameReducer(deepFreeze(flying), { type: 'TRIGGER_PIRATE_AMBUSH' });
}
