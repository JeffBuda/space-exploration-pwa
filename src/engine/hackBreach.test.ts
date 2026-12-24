import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import { createSeededHackBot } from './hackBotTemplates';
import { HACK_BREACH_THRESHOLD, botsHere, rollHackBreach } from './hackBreach';

const bot = createSeededHackBot({
  id: 'bot-1',
  name: 'Freighter Bot',
  archetype: 'arbitrage',
  currentNodeId: 'sol',
  homePortId: 'sol-earth-port',
  awayPortId: 'alpha-ring-port',
  symbol: 'ORE',
  dummyAccountLabel: 'ACCT-ABC-904',
  batchQty: 5,
});

describe('rollHackBreach', () => {
  it('rolls the same number for the same run, bot and attempt', () => {
    const state = createInitialGameState('breach-seed');
    expect(rollHackBreach(state, bot)).toEqual(rollHackBreach(state, bot));
  });

  it('rolls a d100 and succeeds at or above the threshold', () => {
    const state = createInitialGameState('breach-seed');
    for (let attempts = 0; attempts < 200; attempts++) {
      const result = rollHackBreach(state, { ...bot, breachAttempts: attempts });
      expect(result.roll).toBeGreaterThanOrEqual(1);
      expect(result.roll).toBeLessThanOrEqual(100);
      expect(result.threshold).toBe(HACK_BREACH_THRESHOLD);
      expect(result.succeeded).toBe(result.roll >= HACK_BREACH_THRESHOLD);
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

describe('botsHere', () => {
  it('lists only the freighters at the ship’s node', () => {
    const state = {
      ...createInitialGameState('breach-seed'),
      currentLocationId: 'sol',
      hackBots: [bot, { ...bot, id: 'bot-2', currentNodeId: 'tesla' }],
    };
    expect(botsHere(state).map((candidate) => candidate.id)).toEqual(['bot-1']);
  });

  it('reads an older save with no freighters as none here', () => {
    const { hackBots: _omitted, ...rest } = createInitialGameState('breach-seed');
    expect(botsHere(rest)).toEqual([]);
  });
});
