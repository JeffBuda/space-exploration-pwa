import { describe, expect, it } from 'vitest';
import { LANDER } from './constants';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import {
  LANDER_BINDING,
  landerConfigFor,
  landerContext,
  landerProfileOf,
  planLanding,
} from './def';
import { LANDER_SIM } from './sim';
import type { LanderProfile } from './types';
import { gameReducer } from '@/game/gameReducer';

const PROFILES: readonly LanderProfile[] = [
  { kind: 'planet', safety: 'Safe' },
  { kind: 'moon', safety: 'Safe' },
  { kind: 'planet', safety: 'Unsafe' },
  { kind: 'moon', safety: 'Unsafe' },
];

const keyFor = (profile: LanderProfile, index: number, attempt = 1): string =>
  `seed-${String(index)}::MINING_PROBE_LANDER::${landerContext(`body-${String(index)}`, profile)}::${String(attempt)}`;

describe('landerProfileOf', () => {
  it('reads the profile an attempt key carries', () => {
    for (const profile of PROFILES) expect(landerProfileOf(keyFor(profile, 3))).toEqual(profile);
  });

  it('treats a key without a profile as a Safe planet', () => {
    expect(landerProfileOf('plain::key::1')).toEqual({ kind: 'planet', safety: 'Safe' });
  });
});

describe('landerConfigFor params', () => {
  const key = keyFor(PROFILES[0], 5);

  it('equals the untuned course at the default params', () => {
    expect(landerConfigFor(key, { gravityPercent: 100, safeSpeedPercent: 100 })).toEqual(
      landerConfigFor(key)
    );
  });

  it('scales gravity and the safe speeds and leaves the terrain alone', () => {
    const base = landerConfigFor(key);
    const tuned = landerConfigFor(key, { gravityPercent: 200, safeSpeedPercent: 50 });
    expect(tuned.gravityStep).toBe(base.gravityStep * 2);
    expect(tuned.safeMaxVy).toBe(Math.round(base.safeMaxVy / 2));
    expect(tuned.safeMaxVx).toBe(Math.round(base.safeMaxVx / 2));
    expect(tuned.terrain).toEqual(base.terrain);
  });
});

describe('landerConfigFor', () => {
  it('is deterministic and varies by seed', () => {
    const a = keyFor(PROFILES[0], 1);
    expect(landerConfigFor(a)).toEqual(landerConfigFor(a));
    expect(landerConfigFor(a).terrain).not.toEqual(landerConfigFor(keyFor(PROFILES[0], 2)).terrain);
  });

  it('gives a fresh course on a retry of the same body', () => {
    const first = landerConfigFor(keyFor(PROFILES[0], 1, 1));
    const retry = landerConfigFor(keyFor(PROFILES[0], 1, 2));
    expect(retry.terrain).not.toEqual(first.terrain);
  });

  it('builds integer terrain with flat pads inside the world', () => {
    for (const profile of PROFILES) {
      const config = landerConfigFor(keyFor(profile, 7));
      expect(config.terrain).toHaveLength(LANDER.SEGMENTS + 1);
      expect(config.terrain.every(Number.isInteger)).toBe(true);
      expect(config.pads.length).toBeGreaterThanOrEqual(2);
      for (const pad of config.pads) {
        expect(pad.x1).toBeGreaterThanOrEqual(0);
        expect(pad.x2).toBeLessThanOrEqual(LANDER.WORLD_WIDTH);
        const first = pad.x1 / (LANDER.WORLD_WIDTH / LANDER.SEGMENTS);
        expect(config.terrain[first]).toBe(pad.y);
      }
    }
  });

  it('makes Unsafe bodies harder than Safe ones', () => {
    const safe = landerConfigFor(keyFor({ kind: 'planet', safety: 'Safe' }, 1));
    const unsafe = landerConfigFor(keyFor({ kind: 'planet', safety: 'Unsafe' }, 1));
    expect(unsafe.gravityStep).toBeGreaterThan(safe.gravityStep);
    expect(unsafe.safeMaxVy).toBeLessThan(safe.safeMaxVy);
    expect(unsafe.safeMaxVx).toBeLessThan(safe.safeMaxVx);
  });
});

describe('the oracle pilot', () => {
  it('lands every profile on a pad for 250 seeds each', () => {
    for (const profile of PROFILES) {
      for (let index = 0; index < 250; index += 1) {
        const key = keyFor(profile, index);
        const verdict = LANDER_BINDING.judge(key, LANDER_BINDING.solve(key));
        expect(verdict.finalMode, key).toBe('LANDED');
      }
    }
  }, 60_000);

  it('only logs a change of held thrusters', () => {
    const plan = planLanding(landerConfigFor(keyFor(PROFILES[2], 4)));
    expect(plan.length).toBeGreaterThan(0);
    plan.forEach((entry, i) => {
      if (i === 0) return;
      expect(entry.step).toBeGreaterThan(plan[i - 1].step);
      expect(entry.input).not.toEqual(plan[i - 1].input);
    });
    expect(plan.length).toBeLessThan(LANDER_SIM.maxSteps);
  });
});

describe('landing outcomes', () => {
  const state = (): GameState => ({ ...createInitialGameState('lander-out'), currentEnergy: 50 });

  it('a lost landing costs energy, and more on an Unsafe body', () => {
    expect(LANDER.FAILURE_ENERGY_COST.Unsafe).toBeGreaterThan(LANDER.FAILURE_ENERGY_COST.Safe);
    const lost = LANDER_BINDING.onLose(state());
    expect(lost.gamePhase).toBe('ORBITING_BODY');
    expect(lost.currentEnergy).toBe(50 - LANDER.FAILURE_ENERGY_COST.Safe);
  });

  it('a won landing starts mining', () => {
    const won = LANDER_BINDING.onWin(state());
    expect(won.gamePhase).toBe('LANDED_MINING');
    expect(won.milestones.safeLandingsCount).toBe(1);
  });

  it('the reducer ignores a landing submit outside the lander phase', () => {
    const idle = state();
    const log = LANDER_BINDING.solve(keyFor(PROFILES[0], 1));
    expect(gameReducer(idle, { type: 'MINIGAME_SUBMIT', payload: { log } })).toBe(idle);
  });
});
