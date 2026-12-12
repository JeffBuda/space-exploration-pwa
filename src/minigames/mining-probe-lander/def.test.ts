import { describe, expect, it } from 'vitest';
import { LANDER } from './constants';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { LANDER_BINDING, landerContext, landerCourse, planLanding } from './def';
import { landerConfigFor, landerProfileOf } from './config';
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

const configOf = (profile: LanderProfile, index: number, attempt = 1) =>
  landerConfigFor(keyFor(profile, index, attempt), undefined, landerCourse(profile));

describe('landerProfileOf', () => {
  it('reads the profile a run carries as its course', () => {
    for (const profile of PROFILES) {
      expect(landerProfileOf(landerCourse(profile))).toEqual(profile);
    }
  });

  it('treats a run without a course, or with a junk one, as a Safe planet', () => {
    const safePlanet = { kind: 'planet', safety: 'Safe' };
    expect(landerProfileOf(undefined)).toEqual(safePlanet);
    expect(landerProfileOf({ kind: 'star', safety: 'Lava' })).toEqual(safePlanet);
  });

  it('builds a different course for each profile and none from the key alone', () => {
    const terrain = (profile: LanderProfile) =>
      landerConfigFor('same::key::1', undefined, landerCourse(profile)).terrain;
    expect(terrain(PROFILES[0])).not.toEqual(terrain(PROFILES[2]));
    expect(landerConfigFor('same::key::b|Unsafe|moon::1').gravityStep).toBe(
      landerConfigFor('same::key::1', undefined, landerCourse(PROFILES[0])).gravityStep
    );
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
    expect(landerConfigFor(a).terrain).not.toEqual(configOf(PROFILES[0], 2).terrain);
  });

  it('gives a fresh course on a retry of the same body', () => {
    const first = configOf(PROFILES[0], 1, 1);
    const retry = configOf(PROFILES[0], 1, 2);
    expect(retry.terrain).not.toEqual(first.terrain);
  });

  it('builds integer terrain with flat pads inside the world', () => {
    for (const profile of PROFILES) {
      const config = configOf(profile, 7);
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
    const safe = configOf({ kind: 'planet', safety: 'Safe' }, 1);
    const unsafe = configOf({ kind: 'planet', safety: 'Unsafe' }, 1);
    expect(unsafe.gravityStep).toBeGreaterThan(safe.gravityStep);
    expect(unsafe.safeMaxVy).toBeLessThan(safe.safeMaxVy);
    expect(unsafe.safeMaxVx).toBeLessThan(safe.safeMaxVx);
  });
});

describe('a run judges on the course it carries', () => {
  it('wins on its own course and does not owe the key a profile', () => {
    const profile = PROFILES[3];
    const key = keyFor(profile, 9);
    const setup = { course: landerCourse(profile) };
    const log = LANDER_BINDING.solve(key, setup);
    expect(LANDER_BINDING.judge(key, log, setup).won).toBe(true);
    expect(landerConfigFor(key).gravityStep).not.toBe(
      landerConfigFor(key, undefined, setup.course).gravityStep
    );
  });

  it('enters with the body as its subject and its profile as the course', () => {
    const base = createInitialGameState('lander-entry');
    const entry = LANDER_BINDING.entry?.({ ...base, selectedBodyId: 'no-such-body' });
    expect(entry).toEqual({
      context: 'no-such-body|Safe|planet',
      subject: 'no-such-body',
      course: { kind: 'planet', safety: 'Safe', seed: 'lander-entry', bodyId: 'no-such-body' },
    });
  });
});

describe('the oracle pilot', () => {
  it('lands every profile on a pad for 250 seeds each', () => {
    for (const profile of PROFILES) {
      for (let index = 0; index < 250; index += 1) {
        const key = keyFor(profile, index);
        const setup = { course: landerCourse(profile) };
        const verdict = LANDER_BINDING.judge(key, LANDER_BINDING.solve(key, setup), setup);
        expect(verdict.finalMode, key).toBe('LANDED');
      }
    }
  }, 60_000);

  it('only logs a change of held thrusters', () => {
    const plan = planLanding(configOf(PROFILES[2], 4));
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
