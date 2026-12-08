import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { SIGNAL_JAMMER } from './constants';
import { createInitialGameState, gameReducer, type GameState } from './gameStateMachine';
import {
  computeD100Roll,
  createEnemyWaveSpec,
  createJammerRound,
  currentJammerRound,
  INITIAL_PIRATE_AMBUSH,
  isSignalJammed,
  isWithinTolerance,
  jammerLocks,
  retune,
} from './signalJammer';
import type { EnemyWaveSpec, JammerTuning } from './signalJammer.types';

const { FREQUENCY_HZ: FREQ, PERIOD_MS: PERIOD, DURATION_SECONDS } = SIGNAL_JAMMER;

const hopState = (seed = 'jammer-seed'): GameState => ({
  ...createInitialGameState(seed),
  gamePhase: 'IN_TRANSIT',
  currentLocationId: 'alpha',
  activeHop: { fromNodeId: 'alpha', toNodeId: 'beta', remainingSeconds: 300, energyCost: 10 },
});

const ambush = (seed?: string): GameState =>
  gameReducer(hopState(seed), { type: 'TRIGGER_PIRATE_AMBUSH' });

const tick = (seconds: number) =>
  ({ type: 'TICK', payload: { deltaMs: seconds * 1000, deltaSeconds: seconds } }) as const;

const engaged = (frequencyHz: number, periodMs: number): JammerTuning => ({
  frequencyHz,
  periodMs,
  engaged: true,
});

describe('isWithinTolerance', () => {
  it('accepts values on the ±10% edge and rejects just outside it', () => {
    expect(isWithinTolerance(1.1, 1)).toBe(true);
    expect(isWithinTolerance(0.9, 1)).toBe(true);
    expect(isWithinTolerance(1.11, 1)).toBe(false);
    expect(isWithinTolerance(0.89, 1)).toBe(false);
    expect(isWithinTolerance(550, 500)).toBe(true);
    expect(isWithinTolerance(551, 500)).toBe(false);
  });

  it('never matches a non-positive target', () => {
    expect(isWithinTolerance(0, 0)).toBe(false);
    expect(isWithinTolerance(1, -1)).toBe(false);
  });
});

describe('isSignalJammed / jammerLocks', () => {
  const wave: EnemyWaveSpec = { frequencyHz: 3, periodMs: 500 };

  it('a flat (unengaged) jammer never locks, even on the exact values', () => {
    const flat = { frequencyHz: 3, periodMs: 500, engaged: false };
    expect(jammerLocks(wave, flat)).toEqual({ frequency: false, period: false });
    expect(isSignalJammed(wave, flat)).toBe(false);
  });

  it('needs both axes within tolerance', () => {
    expect(isSignalJammed(wave, engaged(3.3, 450))).toBe(true);
    expect(isSignalJammed(wave, engaged(3.4, 500))).toBe(false);
    expect(isSignalJammed(wave, engaged(3, 400))).toBe(false);
    expect(jammerLocks(wave, engaged(3.3, 400))).toEqual({ frequency: true, period: false });
  });
});

describe('retune', () => {
  const flat = createJammerRound(hopState()).tuning;

  it('engages the jammer and moves only the given axis', () => {
    expect(retune(flat, { frequencyHz: 4 })).toEqual({
      frequencyHz: 4,
      periodMs: flat.periodMs,
      engaged: true,
    });
  });

  it('clamps and snaps to the slider grid, and survives NaN', () => {
    expect(retune(flat, { frequencyHz: 99 }).frequencyHz).toBe(FREQ.MAX);
    expect(retune(flat, { periodMs: -5 }).periodMs).toBe(PERIOD.MIN);
    expect(retune(flat, { frequencyHz: 2.34 }).frequencyHz).toBe(2.3);
    expect(retune(flat, { periodMs: 513 }).periodMs).toBe(525);
    expect(retune(flat, { frequencyHz: Number.NaN }).frequencyHz).toBe(FREQ.MIN);
  });
});

describe('seeded carrier wave', () => {
  it('is deterministic for a seed, lane and ambush count', () => {
    expect(createEnemyWaveSpec(ambush())).toEqual(createEnemyWaveSpec(ambush()));
  });

  it('stays on the slider grid and inside the carrier range, whatever the seed', () => {
    for (let i = 0; i < 60; i += 1) {
      const wave = createEnemyWaveSpec(ambush(`seed-${i}`));
      expect(wave.frequencyHz).toBeGreaterThanOrEqual(FREQ.TARGET_MIN);
      expect(wave.frequencyHz).toBeLessThanOrEqual(FREQ.TARGET_MAX);
      expect(Math.round(wave.frequencyHz * 10)).toBeCloseTo(wave.frequencyHz * 10, 6);
      expect(wave.periodMs).toBeGreaterThanOrEqual(PERIOD.TARGET_MIN);
      expect(wave.periodMs).toBeLessThanOrEqual(PERIOD.TARGET_MAX);
      expect(wave.periodMs % PERIOD.STEP).toBe(0);
    }
  });

  it('varies between seeds and between ambushes of the same seed', () => {
    const waves = new Set(
      Array.from({ length: 20 }, (_, i) => JSON.stringify(createEnemyWaveSpec(ambush(`s${i}`))))
    );
    expect(waves.size).toBeGreaterThan(10);
    const first = ambush();
    const second = gameReducer(
      { ...first, gamePhase: 'IN_TRANSIT', ambushTriggeredThisLeg: false },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    expect(second.pirates.ambushCount).toBe(2);
    expect(second.pirates.jammer?.wave).not.toEqual(first.pirates.jammer?.wave);
  });
});

describe('deterministic d100 roll', () => {
  it('is 1..100, reproducible, and keyed by the ambush', () => {
    const state = ambush();
    const roll = computeD100Roll(state);
    expect(roll).toEqual(computeD100Roll(ambush()));
    expect(roll.roll).toBeGreaterThanOrEqual(1);
    expect(roll.roll).toBeLessThanOrEqual(100);
    expect(roll.threshold).toBe(SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD);
    expect(roll.succeeded).toBe(roll.roll >= roll.threshold);
  });

  it('covers both outcomes across seeds', () => {
    const outcomes = new Set(
      Array.from({ length: 40 }, (_, i) => computeD100Roll(ambush(`d-${i}`)).succeeded)
    );
    expect(outcomes).toEqual(new Set([true, false]));
  });
});

describe('ambush lifecycle (pure reducer)', () => {
  it('TRIGGER_PIRATE_AMBUSH starts a flat jammer with the full window and counts the ambush', () => {
    const state = ambush();
    expect(state.gamePhase).toBe('PIRATE_ENCOUNTER');
    expect(state.pirates.ambushCount).toBe(1);
    expect(state.pirates.jammer).toMatchObject({
      remainingSeconds: DURATION_SECONDS,
      tuning: { engaged: false },
    });
  });

  it('currentJammerRound recreates a round for a save that lacks it', () => {
    const bare: GameState = { ...ambush(), pirates: INITIAL_PIRATE_AMBUSH };
    expect(currentJammerRound(bare).remainingSeconds).toBe(DURATION_SECONDS);
  });

  it('tuning onto the carrier wins: IN_TRANSIT, evasion counted, round cleared', () => {
    const state = deepFreeze(ambush());
    const wave = currentJammerRound(state).wave;
    const won = gameReducer(state, { type: 'SET_JAMMER_TUNING', payload: wave });
    expect(won.gamePhase).toBe('IN_TRANSIT');
    expect(won.pirates.jammer).toBeNull();
    expect(won.milestones.piratesEvadedCount).toBe(state.milestones.piratesEvadedCount + 1);
  });

  it('matching only one axis keeps the fight going', () => {
    const state = deepFreeze(ambush());
    const wave = currentJammerRound(state).wave;
    const half = gameReducer(state, {
      type: 'SET_JAMMER_TUNING',
      payload: { frequencyHz: wave.frequencyHz },
    });
    expect(half.gamePhase).toBe('PIRATE_ENCOUNTER');
    expect(jammerLocks(wave, currentJammerRound(half).tuning)).toEqual({
      frequency: true,
      period: false,
    });
  });

  it('running the 10s window out loses: PIRATE_LOSS, no evasion counted', () => {
    const state = deepFreeze(ambush());
    const mid = gameReducer(state, tick(DURATION_SECONDS - 1));
    expect(mid.gamePhase).toBe('PIRATE_ENCOUNTER');
    expect(mid.pirates.jammer?.remainingSeconds).toBeCloseTo(1);
    const lost = gameReducer(mid, tick(1));
    expect(lost.gamePhase).toBe('PIRATE_LOSS');
    expect(lost.pirates.jammer).toBeNull();
    expect(lost.milestones.piratesEvadedCount).toBe(state.milestones.piratesEvadedCount);
  });

  it('the window is the same however it is sliced into ticks', () => {
    const state = ambush();
    const coarse = gameReducer(state, tick(DURATION_SECONDS));
    const fine = Array.from({ length: 100 }).reduce<GameState>(
      (s) => gameReducer(s, tick(0.1)),
      state
    );
    expect(coarse.gamePhase).toBe('PIRATE_LOSS');
    expect(fine.gamePhase).toBe('PIRATE_LOSS');
  });

  it('ACCEPT_D100_ROLL resolves immediately by the seeded roll and records it', () => {
    for (let i = 0; i < 12; i += 1) {
      const state = deepFreeze(ambush(`skip-${i}`));
      const roll = computeD100Roll(state);
      const resolved = gameReducer(state, { type: 'ACCEPT_D100_ROLL' });
      expect(resolved.gamePhase).toBe(roll.succeeded ? 'IN_TRANSIT' : 'PIRATE_LOSS');
      expect(resolved.pirates).toMatchObject({ jammer: null, lastRoll: roll });
      expect(resolved.milestones.piratesEvadedCount).toBe(
        state.milestones.piratesEvadedCount + (roll.succeeded ? 1 : 0)
      );
    }
  });

  it('the next ambush clears the previous roll', () => {
    const rolled = gameReducer(ambush(), { type: 'ACCEPT_D100_ROLL' });
    const again = gameReducer(
      { ...rolled, gamePhase: 'IN_TRANSIT', ambushTriggeredThisLeg: false },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    expect(again.pirates.lastRoll).toBeNull();
  });
});
