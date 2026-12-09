/**
 * Intent ledger contract (ARC-006, INT-001, INT-002).
 *
 * Exhaustiveness is enforced at compile time by `Record<GameAction['type'], ...>`:
 * a new `GameAction` type without a ledger entry is a type error. These tests pin
 * the runtime shape of every entry and exercise each intent's guard and plan.
 */

import { describe, expect, expectTypeOf, it } from 'vitest';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { INTENT_LEDGER } from './ledger';
import type { Intent, Observation } from './types';

const INTERNAL = new Set([
  'ACCEPT_CONTRACT',
  'COMPLETE_INSTALL',
  'CONTINUE_ENDLESS_MODE',
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_ENERGY',
  'ENTER_JOB_BOARD',
  'MINIGAME_ASSIST',
  'MINIGAME_SUBMIT',
  'PIRATE_BREACH',
  'RESET_NEW_RUN',
  'TICK',
  'TIME_SKIP_CLICK',
  'TOGGLE_DEBUG_CONSOLE',
  'TOGGLE_SYSTEM_MENU',
  'TRIGGER_PIRATE_AMBUSH',
  'ACKNOWLEDGE_PIRATE_LOSS',
]);

function baseState(): Observation {
  return {
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 100,
    currentEnergy: 50,
    maxEnergy: 100,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: ['alpha'],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    scannedSystemIds: [],
    revealedNodeIds: ['sol'],
    probes: { recon: 2, survey: 0 },
    activeProbes: [],
    cargo: {},
    discoveredElementIds: [],
    activeContracts: [],
    recentExpiredContracts: [],
    latestRetiredProbeNotice: null,
    elapsedSeconds: 0,
    miningElement: null,
    descentRemainingSeconds: 0,
    scanRemainingSeconds: 0,
  };
}

describe('INTENT_LEDGER', () => {
  it('is exhaustive over every GameAction type', () => {
    expectTypeOf(INTENT_LEDGER).toEqualTypeOf<Record<GameAction['type'], Intent | 'internal'>>();
  });

  it('marks exactly 16 actions internal (sb cannot run them yet)', () => {
    const internal = Object.entries(INTENT_LEDGER)
      .filter(([, entry]) => entry === 'internal')
      .map(([type]) => type)
      .sort();
    expect(internal).toHaveLength(16);
    expect(internal).toEqual([...INTERNAL].sort());
  });

  it('every non-internal intent is well formed', () => {
    for (const entry of Object.values(INTENT_LEDGER)) {
      if (entry === 'internal') continue;
      expect(entry.name).toBeTruthy();
      expect(['read', 'navigate', 'spend', 'risky']).toContain(entry.risk);
      expect(entry.examples.length).toBeGreaterThan(0);
      for (const example of entry.examples) expect(example).toBeTruthy();
      const spoken = entry.speechTemplate({});
      expect(spoken.text).toBeTruthy();
      expect(typeof entry.legal).toBe('function');
      expect(typeof entry.plan).toBe('function');
    }
  });

  it('every intent guard and plan runs against a fixture state', () => {
    for (const [type, entry] of Object.entries(INTENT_LEDGER)) {
      if (entry === 'internal') continue;
      const legal = entry.legal(baseState());
      expect(typeof legal).toBe('boolean');
      const planned = entry.plan(baseState(), {});
      expect(Array.isArray(planned)).toBe(true);
      for (const action of planned) {
        expect(action.type).toBe(type);
      }
    }
  });

  it('SELECT_BODY needs a target and a hub', () => {
    const entry = INTENT_LEDGER.SELECT_BODY as Intent;
    expect(entry.legal(baseState())).toBe(true);
    expect(entry.plan(baseState(), { bodyId: 'sol' })).toEqual([
      { type: 'SELECT_BODY', payload: { bodyId: 'sol' } },
    ]);
    expect(entry.plan(baseState(), {})).toEqual([]);
    const away: Observation = { ...baseState(), gamePhase: 'IN_TRANSIT' };
    expect(entry.legal(away)).toBe(false);
  });

  it('ENGAGE_WARP is legal only from hub or welcome with a route', () => {
    const entry = INTENT_LEDGER.ENGAGE_WARP as Intent;
    expect(entry.legal(baseState())).toBe(true);
    expect(entry.legal({ ...baseState(), gamePhase: 'SPACEPORT_WELCOME' })).toBe(true);
    expect(entry.legal({ ...baseState(), gamePhase: 'IN_TRANSIT' })).toBe(false);
    const planned = entry.plan(baseState(), {});
    expect(planned[0]?.type).toBe('ENGAGE_WARP');
  });

  it('EXECUTE_TRADE needs complete args', () => {
    const entry = INTENT_LEDGER.EXECUTE_TRADE as Intent;
    expect(entry.plan(baseState(), {})).toEqual([]);
    expect(
      entry.plan(baseState(), {
        symbol: 'Fe',
        quantity: 3,
        direction: 'BUY',
        price: 10,
        atomicNumber: 26,
      })
    ).toEqual([
      {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: 10, atomicNumber: 26 },
      },
    ]);
  });

  it('BUY_PROBE and LAUNCH_PROBE need valid tier and direction', () => {
    const buy = INTENT_LEDGER.BUY_PROBE as Intent;
    expect(buy.plan(baseState(), { tierId: 'recon' })).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
    ]);
    expect(buy.plan(baseState(), { tierId: 'nope' })).toEqual([]);
    const launch = INTENT_LEDGER.LAUNCH_PROBE as Intent;
    expect(launch.plan(baseState(), { tierId: 'survey', direction: 'N' })).toEqual([
      { type: 'LAUNCH_PROBE', payload: { tierId: 'survey', direction: 'N' } },
    ]);
    expect(launch.plan(baseState(), { tierId: 'recon', direction: 'X' })).toEqual([]);
  });

  it('ADVANCE_MINING needs a selected element', () => {
    const entry = INTENT_LEDGER.ADVANCE_MINING as Intent;
    const landed: Observation = { ...baseState(), gamePhase: 'LANDED_MINING', miningElement: 'Fe' };
    expect(entry.legal(landed)).toBe(true);
    expect(entry.plan(landed, { elementSymbol: 'Fe', units: 2, atomicNumber: 26 })).toEqual([
      { type: 'ADVANCE_MINING', payload: { elementSymbol: 'Fe', units: 2, atomicNumber: 26 } },
    ]);
    expect(entry.plan(baseState(), {})).toEqual([]);
  });
});
