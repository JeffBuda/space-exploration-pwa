import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import { seededTestBot } from '@/test/hackBotFixtures';
import {
  HACK_BREACH_CHANCE_PERCENT,
  HACK_BREACH_COST_CREDITS,
  canAffordBreach,
  freightersHere,
  rollHackBreach,
} from './hackBreach';

const bot = seededTestBot({
  route: ['sol', 'alpha-ring-port'],
  homePortId: 'sol',
  nodeId: 'sol',
});

describe('rollHackBreach', () => {
  it('rolls the same number for the same run, bot and attempt', () => {
    const state = createInitialGameState('breach-seed');
    expect(rollHackBreach(state, bot)).toEqual(rollHackBreach(state, bot));
  });

  it('rolls a d100 and succeeds at or below the breach chance', () => {
    const state = createInitialGameState('breach-seed');
    for (let attempts = 0; attempts < 200; attempts++) {
      const result = rollHackBreach(state, { ...bot, breachAttempts: attempts });
      expect(result.roll).toBeGreaterThanOrEqual(1);
      expect(result.roll).toBeLessThanOrEqual(100);
      expect(result.threshold).toBe(HACK_BREACH_CHANCE_PERCENT);
      expect(result.succeeded).toBe(result.roll <= HACK_BREACH_CHANCE_PERCENT);
    }
  });

  it('salts the roll by attempt, so a missed breach can be retried', () => {
    const state = createInitialGameState('breach-seed');
    const rolls = new Set(
      Array.from(
        { length: 20 },
        (_, attempts) => rollHackBreach(state, { ...bot, breachAttempts: attempts }).roll
      )
    );
    expect(rolls.size).toBeGreaterThan(1);
  });

  it('does not depend on the clock', () => {
    const state = createInitialGameState('breach-seed');
    const later = { ...state, elapsedSeconds: state.elapsedSeconds + 500 };
    expect(rollHackBreach(later, bot)).toEqual(rollHackBreach(state, bot));
  });
});

describe('freightersHere', () => {
  it('lists only the freighters docked at the ship’s node', () => {
    const state = {
      ...createInitialGameState('breach-seed'),
      currentLocationId: 'sol',
      hackBots: [bot, { ...bot, id: 'bot-2', nodeId: 'tesla' }],
    };
    expect(freightersHere(state).map((candidate) => candidate.id)).toEqual(['bot-1']);
  });

  it('lists nothing for a freighter that is flying between ports', () => {
    const flying = { ...bot, leg: { toNodeId: 'alpha-ring-port', arriveAtSeconds: 500 } };
    const state = {
      ...createInitialGameState('breach-seed'),
      currentLocationId: 'sol',
      hackBots: [flying],
    };
    expect(freightersHere(state)).toEqual([]);
  });

  it('lists nothing while the ship is in transit', () => {
    const state = {
      ...createInitialGameState('breach-seed'),
      currentLocationId: 'sol',
      hackBots: [bot],
      activeHop: { fromNodeId: 'sol', toNodeId: 'tesla', remainingSeconds: 30, energyCost: 1 },
    };
    expect(freightersHere(state)).toEqual([]);
  });

  it('reads an older save with no freighters as none here', () => {
    const { hackBots: _omitted, ...rest } = createInitialGameState('breach-seed');
    expect(freightersHere({ ...rest, currentLocationId: 'sol' })).toEqual([]);
  });
});

describe('canAffordBreach', () => {
  it('requires the attempt cost in hand', () => {
    const state = createInitialGameState('breach-seed');
    expect(canAffordBreach({ ...state, credits: HACK_BREACH_COST_CREDITS })).toBe(true);
    expect(canAffordBreach({ ...state, credits: HACK_BREACH_COST_CREDITS - 1 })).toBe(false);
  });
});
