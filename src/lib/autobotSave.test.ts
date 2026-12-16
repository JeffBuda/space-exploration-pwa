import { describe, expect, it } from 'vitest';
import { DEFAULT_AUTOBOT_ORDERS, INITIAL_AUTOBOT_CHARTER } from '@/engine/autobotCharter';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { exportSave, importSave } from './persistence';
import { withAutobotDefaults } from './autobotSave';

const repaired = (autobot: unknown): unknown => {
  const fixed = withAutobotDefaults({ maxEnergy: 100, autobot });
  return typeof fixed === 'object' && fixed !== null && 'autobot' in fixed
    ? fixed.autobot
    : undefined;
};

describe('withAutobotDefaults', () => {
  it('gives a save from before AutoBot an idle charter', () => {
    expect(repaired(undefined)).toEqual(INITIAL_AUTOBOT_CHARTER);
    expect(repaired('nonsense')).toEqual(INITIAL_AUTOBOT_CHARTER);
  });

  it('leaves anything that is not a save record alone', () => {
    expect(withAutobotDefaults(null)).toBeNull();
    expect(withAutobotDefaults(7)).toBe(7);
  });

  it('keeps a valid charter exactly as saved, minus the last-step memory', () => {
    const saved = {
      ...INITIAL_AUTOBOT_CHARTER,
      id: 'autobot-7',
      mode: 'PAUSED',
      objective: 'ROUTE_AND_SCAN',
      targetSystemId: 'sys-001',
      targetSystemCount: 4,
      systemsSurveyedCount: 2,
      bodiesScannedCount: 5,
      hopsTakenCount: 3,
      visitedCharterSystemIds: ['sol', 'sys-001'],
      statusReason: 'Stop rule triggered on scanned body',
      lastEmittedActionType: 'SELECT_BODY',
      orders: { ...DEFAULT_AUTOBOT_ORDERS, minEnergyReserve: 30, bodyFilter: 'PLANETS_ONLY' },
    };
    const { lastEmittedActionType, ...expected } = saved;
    expect(lastEmittedActionType).toBe('SELECT_BODY');
    expect(repaired(saved)).toEqual(expected);
  });

  it('keeps the d100 rule off for a save that predates it, and keeps a saved choice', () => {
    const orders = (saved: unknown) => (repaired({ orders: saved }) as { orders: unknown }).orders;
    expect(orders({ maxHops: 5 })).toMatchObject({ allowMinigameD100: false });
    expect(DEFAULT_AUTOBOT_ORDERS.allowMinigameD100).toBe(false);
    expect(orders({ allowMinigameD100: true })).toMatchObject({ allowMinigameD100: true });
    expect(orders({ allowMinigameD100: 'yes' })).toMatchObject({ allowMinigameD100: false });
  });

  it('repairs every damaged field to something the planner can use', () => {
    const next = repaired({
      id: 42,
      mode: 'FLYING',
      objective: 'CONQUER',
      targetSystemCount: -3,
      systemsSurveyedCount: 'many',
      bodiesScannedCount: Number.NaN,
      hopsTakenCount: -1,
      visitedCharterSystemIds: ['sol', 7, null],
      statusReason: '   ',
      orders: { minEnergyReserve: 'lots', scanSystems: 'yes', bodyFilter: 'MOONS', maxHops: 1e9 },
    });
    expect(next).toEqual({
      ...INITIAL_AUTOBOT_CHARTER,
      visitedCharterSystemIds: ['sol'],
      orders: { ...DEFAULT_AUTOBOT_ORDERS, maxHops: 99 },
    });
  });

  it('clamps an oversized reserve and target count', () => {
    const next = repaired({
      ...INITIAL_AUTOBOT_CHARTER,
      targetSystemCount: 9999,
      orders: { ...DEFAULT_AUTOBOT_ORDERS, minEnergyReserve: 9999 },
    });
    expect(next).toMatchObject({ targetSystemCount: 50, orders: { minEnergyReserve: 100 } });
  });

  it('idles a route charter that lost its target', () => {
    const next = repaired({
      ...INITIAL_AUTOBOT_CHARTER,
      mode: 'ACTIVE',
      objective: 'ROUTE_AND_SCAN',
    });
    expect(next).toMatchObject({ mode: 'IDLE', objective: 'ROUTE_AND_SCAN' });
  });

  it('survives a save and a load', () => {
    const state = {
      ...createInitialGameState('autobot-save'),
      gamePhase: 'STAR_SYSTEM_HUB' as const,
      autobot: { ...INITIAL_AUTOBOT_CHARTER, mode: 'ACTIVE' as const, statusReason: 'Surveying' },
    };
    const loaded = importSave(exportSave(state, 1));
    expect(loaded?.state.autobot).toMatchObject({ mode: 'ACTIVE', statusReason: 'Surveying' });
  });

  it('loads a save that predates AutoBot as an idle charter', () => {
    const { autobot, ...legacy } = {
      ...createInitialGameState('autobot-legacy'),
      gamePhase: 'STAR_SYSTEM_HUB' as const,
    };
    expect(autobot.mode).toBe('IDLE');
    const json = JSON.stringify({
      schema: 'space_idle_save_v1',
      state: legacy,
      lastTimestampMs: 1,
    });
    expect(importSave(json)?.state.autobot).toEqual(INITIAL_AUTOBOT_CHARTER);
  });
});
